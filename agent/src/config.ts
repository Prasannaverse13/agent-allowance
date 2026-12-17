import { agentPolicyDeployment, requireEnv } from "@agent-allowance/core/node";
import { AgentWallet } from "./wallet";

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
