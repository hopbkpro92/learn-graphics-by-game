import { join } from "node:path";
import type { NextConfig } from "next";

const repoRoot = join(process.cwd(), "..");

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  transpilePackages: ["@lgbg/content"],
};

export default config;
