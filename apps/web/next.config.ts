import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

const root = join(import.meta.dirname, "../..");
// Server routes read the demo keys from the repo's .env. Nothing here is exposed to the browser.
if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));

const config: NextConfig = {
  transpilePackages: ["@agent-allowance/core", "@agent-allowance/policy-client"],
  turbopack: { root },
  agentRules: false,
  experimental: { agentUpgrade: false },
};
export default config;
