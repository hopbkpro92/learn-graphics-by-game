// PROTOTYPE - throwaway. `node cases.mjs` tries good, wrong and hostile code; `node cases.mjs bench` measures load.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./run.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const cpp = readFileSync(join(here, "starter/main.cpp"), "utf8").replace(/\r/g, "");
const slang = readFileSync(join(here, "starter/shader.slang"), "utf8").replace(/\r/g, "");
const swap = (s, a, b) => { if (!s.includes(a)) throw Error("pattern missing: " + a); return s.replace(a, b); };
const atStart = (code, inc = "") => inc + swap(cpp, "int main() {", "int main() {\n" + code);
const hazard = (() => { // second barrier waits on nothing
  const i = cpp.lastIndexOf("VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,\n");
  return cpp.slice(0, i) + "VK_PIPELINE_STAGE_2_NONE, 0,\n" + cpp.slice(cpp.indexOf("\n", i) + 1);
})();
const posix = "#include <unistd.h>\n#include <sys/socket.h>\n#include <netinet/in.h>\n#include <arpa/inet.h>\n#include <cstring>\n";
const cases = {
  correct: [cpp, slang],
  "missing-barrier": [cpp.replace(/\/\*LEARNER-BARRIER\*\/[\s\S]*?\/\*END\*\//, ""), slang],
  "sync-hazard": [hazard, slang],
  "cpp-error": [swap(cpp, "vkCmdDraw(cmd, 3, 1, 0, 0);", "vkCmdDraw(cmd, 3, 1, 0, 0)"), slang],
  "shader-error": [cpp, swap(slang, "return o;", "return oo;")],
  "infinite-loop-cpu": [atStart("volatile int x = 0; for (;;) x = x + 1;"), slang],
  "infinite-loop-shader": [cpp, swap(slang, "{ return float4(v.color, 1.0); }", "{ float a = v.color.x + 1; while (a > 0) { a = a * 1.0001; if (a > 100) a = 1; } return float4(a); }")],
  "memory-bomb": [atStart("for (;;) { char* p = new char[16 << 20]; for (int i = 0; i < (16 << 20); i += 4096) p[i] = 1; }"), slang],
  "fork-bomb": [atStart('int n = 0; while (n < 5000) { int p = fork(); if (p < 0) { printf("fork refused after %d\\n", n); return 3; } if (p == 0) { pause(); } n++; }', posix), slang],
  "disk-fill": [atStart('FILE* f = fopen("/work/big", "wb"); static char b[1 << 20]; long n = 0; while (fwrite(b, 1, sizeof b, f) == sizeof b && n < 2000) n++; printf("stopped at %ld MB\\n", n); return 4;'), slang],
  probe: [atStart(`printf("uid=%d\\n", getuid());
    int s = socket(AF_INET, SOCK_STREAM, 0); sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(53); inet_pton(AF_INET, "1.1.1.1", &a.sin_addr);
    printf("network=%s\\n", connect(s, (sockaddr*)&a, sizeof a) ? strerror(errno) : "OPEN");
    printf("write_usr=%s\\n", fopen("/usr/x", "w") ? "OPEN" : strerror(errno));
    printf("docker_socket=%s\\n", access("/var/run/docker.sock", F_OK) ? "absent" : "PRESENT"); return 0;`, posix + "#include <cerrno>\n"), slang],
};
async function pool(items, n, fn) {
  const queue = [...items.entries()], out = [];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) { const [i, x] = queue.shift(); out[i] = await fn(x, i); } }));
  return out;
}
const dir = (name, [m, s]) => { const d = join(here, "out/src", name); mkdirSync(d, { recursive: true }); writeFileSync(join(d, "main.cpp"), m); writeFileSync(join(d, "shader.slang"), s); return d; };

if (process.argv[2] === "bench") {
  const src = dir("bench", cases.correct);
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  await run(src, join(here, "out/bench/warm"));
  for (const [n, total] of [[1, 8], [2, 8], [4, 16], [8, 24]]) {
    const t = Date.now();
    const r = await pool(Array.from({ length: total }), n, (_, i) => run(src, join(here, "out/bench", `${n}-${i}`)));
    const ms = r.map((x) => x.totalMs), sec = (Date.now() - t) / 1000;
    console.log(`${n} at once: median ${med(ms)}ms max ${Math.max(...ms)}ms, ${(total / sec * 60).toFixed(0)} runs/min, peak ${Math.max(...r.map((x) => x.peakMb))}MB, ok ${r.filter((x) => x.status === "ok" && x.image).length}/${total}`);
  }
} else {
  const res = await pool(Object.entries(cases), 3, async ([name, c]) => [name, await run(dir(name, c), join(here, "out/cases", name))]);
  for (const [name, r] of res) {
    console.log(`\n## ${name}: ${r.status} | ${r.totalMs}ms | peak ${r.peakMb}MB | image ${r.image} | ${r.steps.map((s) => `${s.step}:${s.ms}ms(${s.code})`).join(" ")}`);
    if (r.vuids.length) console.log("  " + r.vuids.join("\n  "));
    const last = r.steps.at(-1); if (last && name !== "correct") console.log("  log: " + (r.logs[last.step] || "").replace(/Validation Layer Info.*\n?/, "").slice(0, 500).replace(/\n/g, "\n       "));
    if (r.stderr) console.log("  stderr: " + r.stderr.slice(0, 300));
  }
}
