// Decides whether a Run made the Vulkan calls a Challenge asks for. Works on the recording of the Run, which
// gfxrecon-convert turned into one JSON object per line.
import type { ArgsPattern, Check, Pattern } from "@lgbg/content";

export type VulkanCall = { name: string; args: unknown };

/** The calls that succeeded, in order. */
export function readCalls(jsonLines: string): VulkanCall[] {
  return jsonLines.split("\n").filter(Boolean).flatMap((line) => {
    const call = JSON.parse(line).function;
    const succeeded = call && (call.return === undefined || call.return === "VK_SUCCESS");
    return succeeded ? [{ name: call.name, args: call.args }] : [];
  });
}

export function passes({ call, args, min, max }: Check, calls: VulkanCall[]): boolean {
  const count = calls.filter((made) => made.name === call && matches(args, made.args)).length;
  return count >= min && count <= max;
}

/** A pattern names only what matters. Everything it leaves out may have any value. */
function matches(pattern: Pattern, actual: unknown): boolean {
  if (Array.isArray(pattern)) {
    return Array.isArray(actual) && pattern.every((wanted) => actual.some((item) => matches(wanted, item)));
  }
  if (typeof pattern === "object" && pattern !== null) {
    if (typeof actual !== "object" || actual === null) return false;
    const fields = actual as Record<string, unknown>;
    return Object.entries(pattern as ArgsPattern).every(([name, wanted]) =>
      name === "pNext" && wanted !== null ? pNextHas(wanted, fields.pNext) : matches(wanted, fields[name]),
    );
  }
  // Flags are written as "A|B". The pattern lists the flags that must be set.
  if (typeof pattern === "string" && typeof actual === "string") {
    const set = actual.split("|");
    return pattern.split("|").every((flag) => set.includes(flag));
  }
  // Vulkan stores 32-bit floats, so 0.2 comes back as 0.20000000298.
  if (typeof pattern === "number" && typeof actual === "number" && !Number.isInteger(pattern)) {
    return Math.fround(pattern) === Math.fround(actual);
  }
  return pattern === actual;
}

/** Structs in a pNext chain can come in any order. */
function pNextHas(wanted: Pattern, chain: unknown): boolean {
  for (let struct = chain; typeof struct === "object" && struct !== null; struct = (struct as { pNext?: unknown }).pNext) {
    if (matches(wanted, struct)) return true;
  }
  return false;
}
