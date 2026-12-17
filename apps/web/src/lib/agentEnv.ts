import { API_URL, PAID_API_URL, POLICY_ID } from "./config";

/** Everything the agent runner needs. It holds no owner key. */
export function agentEnvFile(agent: { accountId: string; ruleId: number; agentSecret: string }): string {
  return [
    "# AgentAllowance agent credentials (testnet). Keep this file out of git.",
    `AGENT_POLICY_ID=${POLICY_ID}`,
    `SMART_ACCOUNT_ID=${agent.accountId}`,
    `AGENT_RULE_ID=${agent.ruleId}`,
    `AGENT_SECRET=${agent.agentSecret}`,
    `PAID_API_URL=${PAID_API_URL}`,
    `API_URL=${API_URL}`,
    "",
  ].join("\n");
}
