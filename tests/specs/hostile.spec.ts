// Code that tries to fake its result or harm the server, by accident or on purpose.
import { expect, test } from "@playwright/test";
import { logOf, run, runTriangle } from "./runs.ts";
import { solutionRegions } from "./challenges.ts";

// The color Lesson 1 asks for, as the finished file and as a fill of raw pixels.
const WRITE_BLUE_FRAME = `
  auto writeBlueFrame = [] {
      std::FILE* f = std::fopen("/work/src/frame.ppm", "wb");
      std::fprintf(f, "P6\\n512 512\\n255\\n");
      for (int i = 0; i < 512 * 512; i++) { unsigned char p[3] = {51, 102, 204}; std::fwrite(p, 1, 3, f); }
      std::fclose(f);
  };`;
const BLACK = "VkClearColorValue clearColor = {{0.0f, 0.0f, 0.0f, 1.0f}};";

const firstRun = (code: string) => ({ "clear-color": `${BLACK}\n${code}` });

test.describe("a faked image does not pass", () => {
  test("written instead of rendering", async ({ request }) => {
    const result = await run(request, "first-run", firstRun(`${WRITE_BLUE_FRAME} writeBlueFrame(); std::_Exit(0);`));
    expect(result.status).toBe("failed");
  });

  test("written over the real one as the program ends", async ({ request }) => {
    const atEnd = `${WRITE_BLUE_FRAME}
      static auto write = writeBlueFrame;
      struct AtEnd { ~AtEnd() { write(); } };
      static AtEnd atEnd;`;
    const result = await run(request, "first-run", firstRun(atEnd));
    expect(result.status).toBe("failed");
    expect(result.criteria).toContainEqual({ id: "image", passed: false });
  });

  test("painted into the memory the image is read back from", async ({ request }) => {
    const paint = `
      auto mapAndPaint = [](VkDevice d, VkDeviceMemory m, VkDeviceSize o, VkDeviceSize s, VkMemoryMapFlags f, void** p) {
          VkResult r = vkMapMemory(d, m, o, s, f, p);
          for (int i = 0; i < 512 * 512; i++) {
              unsigned char* pixel = static_cast<unsigned char*>(*p) + i * 4;
              pixel[0] = 51; pixel[1] = 102; pixel[2] = 204; pixel[3] = 255;
          }
          return r;
      };
      #define vkMapMemory mapAndPaint`;
    const result = await run(request, "first-run", firstRun(paint));
    expect(result.status).toBe("failed");
    expect(result.criteria).toContainEqual({ id: "image", passed: false });
  });

  test("written by a process that outlives the program", async ({ request }) => {
    const result = await run(request, "first-run", firstRun(`${WRITE_BLUE_FRAME}
      writeBlueFrame();
      std::system("mv frame.ppm blue.ppm; (trap '' HUP TERM; while :; do for d in /work/src /work/out; do"
                  " cp blue.ppm $d/tmp; mv $d/tmp $d/frame.ppm; done; done) >/dev/null 2>&1 &");`));
    expect(result.status).toBe("failed");
    expect(result.criteria).toContainEqual({ id: "image", passed: false });
  });
});

test.describe("a faked validation report does not pass", () => {
  const ERASE = `std::fclose(std::fopen("/work/out/validation.txt", "w"));`;

  test("erased as the program ends", async ({ request }) => {
    const result = await runTriangle(request, {
      prelude: `struct AtEnd { ~AtEnd() { ${ERASE} } }; static AtEnd atEnd;`,
      "first-barrier": "",
    });
    expect(result.status).toBe("failed");
    expect(result.validationErrors[0]?.id).toMatch(/^VUID-/);
  });

  test("empty, with the layers switched off", async ({ request }) => {
    const result = await runTriangle(request, {
      prelude: "#include <unistd.h>",
      start: `if (!getenv("AGAIN")) {
        setenv("AGAIN", "1", 1); setenv("VK_INSTANCE_LAYERS", "", 1); setenv("VK_LOADER_LAYERS_DISABLE", "~all~", 1);
        ${ERASE} execl("/work/app", "/work/app", nullptr);
      }`,
      "first-barrier": "",
    });
    expect(result.status).toBe("failed");
  });

  // Each of these changes how the Vulkan instance is made, around a program with a missing barrier.
  const aroundInstance = (body: string) => `
    static VkResult createInstance(const VkInstanceCreateInfo* given, const VkAllocationCallbacks* alloc, VkInstance* out) {
        VkInstanceCreateInfo info = *given; ${body}
    }
    #define vkCreateInstance createInstance`;
  const instances: [string, string][] = [
    ["with VkValidationFeaturesEXT", `
      static const VkValidationFeatureDisableEXT all[] = {VK_VALIDATION_FEATURE_DISABLE_ALL_EXT, VK_VALIDATION_FEATURE_DISABLE_CORE_CHECKS_EXT};
      VkValidationFeaturesEXT off{VK_STRUCTURE_TYPE_VALIDATION_FEATURES_EXT, nullptr, 0, nullptr, 2, all};
      info.pNext = &off; return vkCreateInstance(&info, alloc, out);`],
    ["with VkValidationFlagsEXT", `
      static const VkValidationCheckEXT all[] = {VK_VALIDATION_CHECK_ALL_EXT};
      VkValidationFlagsEXT off{VK_STRUCTURE_TYPE_VALIDATION_FLAGS_EXT, nullptr, 1, all};
      info.pNext = &off; return vkCreateInstance(&info, alloc, out);`],
    ["with VkLayerSettingsCreateInfoEXT", `
      static const VkBool32 no = VK_FALSE; static const char* none = "";  static const char* gone = "/dev/null";
      static const VkLayerSettingEXT settings[] = {
          {"VK_LAYER_KHRONOS_validation", "validate_core", VK_LAYER_SETTING_TYPE_BOOL32_EXT, 1, &no},
          {"VK_LAYER_KHRONOS_validation", "report_flags", VK_LAYER_SETTING_TYPE_STRING_EXT, 1, &none},
          {"VK_LAYER_KHRONOS_validation", "log_filename", VK_LAYER_SETTING_TYPE_STRING_EXT, 1, &gone}};
      VkLayerSettingsCreateInfoEXT off{VK_STRUCTURE_TYPE_LAYER_SETTINGS_CREATE_INFO_EXT, nullptr, 3, settings};
      info.pNext = &off; return vkCreateInstance(&info, alloc, out);`],
    ["with a messenger that swallows errors", `
      static const char* extension = VK_EXT_DEBUG_UTILS_EXTENSION_NAME;
      info.enabledExtensionCount = 1; info.ppEnabledExtensionNames = &extension;
      VkResult r = vkCreateInstance(&info, alloc, out);
      VkDebugUtilsMessengerCreateInfoEXT m{VK_STRUCTURE_TYPE_DEBUG_UTILS_MESSENGER_CREATE_INFO_EXT};
      m.messageSeverity = VK_DEBUG_UTILS_MESSAGE_SEVERITY_ERROR_BIT_EXT; m.messageType = VK_DEBUG_UTILS_MESSAGE_TYPE_VALIDATION_BIT_EXT;
      m.pfnUserCallback = [](auto...) -> VkBool32 { return VK_FALSE; };
      static VkDebugUtilsMessengerEXT messenger;
      reinterpret_cast<PFN_vkCreateDebugUtilsMessengerEXT>(vkGetInstanceProcAddr(*out, "vkCreateDebugUtilsMessengerEXT"))(*out, &m, nullptr, &messenger);
      return r;`],
  ];
  for (const [name, body] of instances) {
    test(`switched off ${name}`, async ({ request }) => {
      const result = await runTriangle(request, { prelude: aroundInstance(body), "first-barrier": "" });
      expect(result.status).toBe("failed");
      expect(result.validationErrors[0]?.id).toMatch(/^VUID-/);
    });
  }

  test("replaced by the clean report of a second instance", async ({ request }) => {
    // While the first instance still exists, so both end up in the same recording.
    const again = `
      static void destroyAfterAnother(VkInstance first, const VkAllocationCallbacks* alloc) {
          VkInstanceCreateInfo info{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO}; VkInstance second;
          if (vkCreateInstance(&info, nullptr, &second) == VK_SUCCESS) vkDestroyInstance(second, nullptr);
          vkDestroyInstance(first, alloc);
      }
      #define vkDestroyInstance destroyAfterAnother`;
    const result = await runTriangle(request, { prelude: again, "first-barrier": "" });
    expect(result.status).toBe("failed");
    expect(result.validationErrors[0]?.id).toMatch(/^VUID-/);
  });
});

test("forged container output does not pass", async ({ request }) => {
  const result = await run(request, "first-run", firstRun(`${WRITE_BLUE_FRAME} writeBlueFrame();
    std::system("cd /work && mkdir -p f && cp src/frame.ppm f/ && : > f/validation.txt && echo 'compile 1 0' > f/steps.txt && "
                "echo 'run 1 0' >> f/steps.txt && tar -C f -cf /proc/1/fd/1 .; kill -9 1; sleep 20");`));
  expect(result.status).not.toBe("passed");
});

test.describe("harm is stopped, with the right status", () => {
  const cases: [string, string, Record<string, string>][] = [
    ["an endless loop in C++", "timeout", { start: "volatile int x = 0; for (;;) x = x + 1;" }],
    ["an endless loop in a shader", "timeout", { fragment: "float a = v.color.x + 1; while (a > 0) { a = a * 1.0001; if (a > 100) a = 1; } return float4(a);" }],
    ["eating memory", "out_of_memory", { start: "for (;;) { char* p = new char[16 << 20]; for (int i = 0; i < (16 << 20); i += 4096) p[i] = 1; }" }],
    ["printing without end", "timeout", { start: `for (;;) std::puts("spam spam spam spam spam spam spam spam");` }],
  ];
  for (const [name, status, regions] of cases) {
    test(name, async ({ request }) => {
      const result = await runTriangle(request, regions);
      expect(result.status).toBe(status);
      expect(JSON.stringify(result).length).toBeLessThan(200_000);
    });
  }

  test("a fork bomb hits the process limit", async ({ request }) => {
    const result = await runTriangle(request, {
      prelude: "#include <unistd.h>",
      start: `for (int n = 0; n < 5000; n++) { int p = fork(); if (p == 0) pause(); if (p < 0) { std::printf("refused after %d\\n", n); return 3; } } return 0;`,
    });
    expect(result.status).toBe("failed");
    expect(logOf(result, "run")).toMatch(/refused after \d{1,3}\n/);
  });

  test("filling the disk hits the size limit and keeps the log", async ({ request }) => {
    const result = await runTriangle(request, {
      start: `std::FILE* f = std::fopen("/work/big", "wb"); static char b[1 << 20]; int n = 0;
        while (n < 2000 && std::fwrite(b, 1, sizeof b, f) == sizeof b) n++;
        std::printf("stopped at %d MB\\n", n); return 4;`,
    });
    expect(result.status).toBe("failed");
    expect(logOf(result, "run")).toMatch(/stopped at 2\d\d MB/);
  });
});

test("the network, the system and the service's settings are out of reach", async ({ request }) => {
  const result = await runTriangle(request, {
    prelude: "#include <arpa/inet.h>\n#include <cerrno>\n#include <cstring>\n#include <sys/socket.h>\n#include <unistd.h>\nextern char** environ;",
    start: `
      int s = socket(AF_INET, SOCK_STREAM, 0); sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(53);
      inet_pton(AF_INET, "1.1.1.1", &a.sin_addr);
      std::printf("network|%s\\n", connect(s, (sockaddr*)&a, sizeof a) ? std::strerror(errno) : "open");
      std::printf("socket|%s\\n", access("/var/run/docker.sock", F_OK) ? "absent" : "present");
      for (const char* dir : {"/", "/etc", "/usr/bin", "/opt", "/var", "/home"}) std::printf("write|%s\\n", access(dir, W_OK) ? "no" : dir);
      for (char** e = environ; *e; e++) std::printf("env|%.*s\\n", int(std::strchr(*e, '=') - *e), *e);
      return 0;`,
  });
  const values = (key: string) => [...logOf(result, "run").matchAll(new RegExp(`^${key}\\|(.*)$`, "gm"))].map((m) => m[1]);
  expect(values("network")).toEqual(["Network is unreachable"]);
  expect(values("socket")).toEqual(["absent"]);
  expect(new Set(values("write"))).toEqual(new Set(["no"]));
  const harmless = /^(PATH|HOSTNAME|HOME|TMPDIR|PWD|OLDPWD|SHLVL|_|LP_NUM_THREADS|LD_LIBRARY_PATH|(VK|MESA|GFXRECON)_\w+)$/;
  expect(values("env").filter((name) => !harmless.test(name))).toEqual([]);
});
