import { formatUsdc, type AgentView } from "@agent-allowance/core";
import type { CardCondition, CardFace } from "@/components/AgentCard";
import { timeLeft } from "./format";

export function cardFace(agent: AgentView, now: number): CardFace {
  const expires = timeLeft(agent.expiresAt, now);
  return {
    title: `Agent ${agent.ruleId}`,
    paint: agent.ruleId - 1,
    remaining: Number(formatUsdc(agent.remaining)),
    cap: Number(formatUsdc(agent.dailyCap)),
    perTxMax: formatUsdc(agent.perTxMax),
    expires: expires === "Expired" ? expires : `${expires} left`,
  };
}

export const cardCondition = (agent: AgentView): CardCondition =>
  agent.revoked ? "cut" : agent.paused ? "frozen" : "ok";
