import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { ROOT, agentPolicyDeployment, requireEnv } from "@agent-allowance/core/node";
import { AgentWallet } from "./wallet";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    /** Credentials exported from the dashboard. They replace the ones in .env. */
    env: { type: "string" },
    once: { type: "boolean", default: false },
  },
});
if (values.env) Object.assign(process.env, parseEnv(readFileSync(resolve(ROOT, values.env), "utf8")));

export const once = values.once;
export const goal = positionals.join(" ").trim();
export const paidApi = (process.env.PAID_API_URL || "http://localhost:4021").replace(/\/$/, "");

export function walletFromEnv(): AgentWallet {
  return new AgentWallet({
    policyId: process.env.AGENT_POLICY_ID || agentPolicyDeployment().contractId,
    accountId: requireEnv("SMART_ACCOUNT_ID"),
    ruleId: Number(requireEnv("AGENT_RULE_ID")),
    agentSecret: requireEnv("AGENT_SECRET"),
    apiUrl: process.env.API_URL,
  });
}
