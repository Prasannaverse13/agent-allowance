import type { AgentView } from "@agent-allowance/core";
import { usdc } from "@/lib/format";

export function SpendMeter({ agent }: { agent: AgentView }) {
  return (
    <label className="block">
      <span data-testid="spent">{usdc(agent.spent)} of {usdc(agent.dailyCap)} spent in the last 24 hours. {usdc(agent.remaining)} left.</span>
      <meter className="block w-full" min={0} max={Number(agent.dailyCap)} value={Number(agent.spent)} />
    </label>
  );
}
