import type { AgentView } from "@agent-allowance/core";

/** In the order the contract checks them. */
export function agentState(agent: AgentView, now: number): string {
  if (agent.revoked) return "Revoked";
  if (agent.paused) return "Paused";
  if (agent.expiresAt * 1000 <= now) return "Expired";
  if (agent.remaining === "0") return "Cap reached";
  return "Active";
}
