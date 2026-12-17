/** Node-only helpers. The browser imports "@agent-allowance/core" without this file. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export * from "./index";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
export const ENV_FILE = join(ROOT, ".env");

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run "pnpm demo:setup" or see .env.example.`);
  return value;
}

/** Set keys in .env, keeping every other line. */
export function updateEnvFile(values: Record<string, string>): void {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8").trimEnd().split(/\r?\n/) : [];
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const index = lines.findIndex((l) => l.startsWith(`${key}=`));
    if (index >= 0) lines[index] = line;
    else lines.push(line);
    process.env[key] = value;
  }
  writeFileSync(ENV_FILE, `${lines.join("\n").trim()}\n`, { mode: 0o600 });
}

export interface Deployment {
  contractId: string;
  wasmHash: string;
  uploadTx: string;
  deployTx: string;
}

/** The AgentPolicy deployment recorded by `pnpm contract:deploy`. */
export function agentPolicyDeployment(): Deployment {
  return JSON.parse(readFileSync(join(ROOT, "deployments/testnet.json"), "utf8")).agentPolicy;
}
