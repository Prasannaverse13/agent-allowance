"use client";
import Link from "next/link";
import type { AgentView } from "@agent-allowance/core";
import { useNow } from "@/hooks/useNow";
import { agentState } from "@/lib/agentState";
import { short, timeLeft, usdc } from "@/lib/format";
import { RevokeButton } from "./RevokeButton";
import { SpendMeter } from "./SpendMeter";
import { Section } from "./ui";

export function Agents({ agents, refresh }: { agents: AgentView[]; refresh: () => Promise<void> }) {
  const now = useNow();
  return (
    <Section title="Agents">
      {agents.length === 0 && <p>No agents yet.</p>}
      <ul className="space-y-4">
        {agents.map((agent) => (
          <li key={agent.id} data-testid={`agent-${agent.ruleId}`} className="space-y-2 rounded border border-neutral-300 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/agents/${encodeURIComponent(agent.id)}`} className="font-semibold underline">Agent {agent.ruleId} ({short(agent.publicKey)})</Link>
              <span data-testid="agent-state">{agentState(agent, now)}</span>
            </div>
            <SpendMeter agent={agent} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>Max {usdc(agent.perTxMax)} per payment. Expires in {timeLeft(agent.expiresAt, now)}.</span>
              <RevokeButton agent={agent} refresh={refresh} />
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
