"use client";
import { Pause, Play, Plus } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { formatUsdc, type AgentView } from "@agent-allowance/core";
import { useAction } from "@/hooks/useAction";
import { useNow } from "@/hooks/useNow";
import { useOwner } from "@/hooks/useOwner";
import { agentState } from "@/lib/agentState";
import { cardCondition, cardFace } from "@/lib/cardFace";
import { AgentCard } from "./AgentCard";
import { AnimatedNumber } from "./AnimatedNumber";
import type { LoadedAccount } from "./AppShell";
import { FundDialog } from "./FundDialog";
import { NewAgentDialog } from "./NewAgentDialog";
import { Receipt } from "./Receipt";
import { RevokeButton } from "./RevokeButton";
import { Button, ErrorText, Spinner } from "./ui";

export function Dashboard({ account, stats, feed, live, refresh }: LoadedAccount) {
  const { owner } = useOwner();
  const now = useNow();
  const [funding, setFunding] = useState(false);
  const [adding, setAdding] = useState(false);
  const pause = useAction(useCallback(async () => {
    await owner!.setPaused(!account.paused);
    await refresh();
  }, [owner, account.paused, refresh]));
  // Working cards first, cut ones last.
  const agents = [...account.agents].sort((a, b) => Number(a.revoked) - Number(b.revoked) || b.ruleId - a.ruleId);
  const nextRuleId = Math.max(0, ...account.agents.map((a) => a.ruleId)) + 1;

  return (
    <div className="grid gap-x-12 gap-y-10 pt-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div>
        <section aria-label="Balance" className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-lg font-medium">In your account</p>
            <p data-testid="balance" className="flex items-baseline gap-3 leading-none">
              <span className="text-[clamp(4rem,9vw,7.5rem)] font-bold tracking-[-0.03em] tabular-nums">
                <AnimatedNumber value={Number(formatUsdc(account.balance))} />
              </span>
              <span className="text-2xl font-semibold">USDC</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setFunding(true)}><Plus size={18} /> Add funds</Button>
            {agents.some((a) => !a.revoked) && (
              <Button tone={account.paused ? "ink" : "plain"} onClick={() => pause.run()} disabled={pause.pending}>
                {pause.pending ? <Spinner /> : account.paused ? <Play size={18} /> : <Pause size={18} />}
                {account.paused ? "Resume all agents" : "Pause all agents"}
              </Button>
            )}
          </div>
        </section>
        <div className="mt-2"><ErrorText>{pause.error}</ErrorText></div>

        <div className="mt-10 mb-5 flex items-center justify-between gap-4">
          <h2 className="text-3xl font-semibold tracking-tight">Agents</h2>
          <Button tone="cta" onClick={() => setAdding(true)}><Plus size={18} /> New agent</Button>
        </div>
        {agents.length === 0 ? <NoAgents onAdd={() => setAdding(true)} /> : (
          <ul className="grid gap-x-7 gap-y-9 sm:grid-cols-2">
            {agents.map((agent) => <AgentTile key={agent.id} agent={agent} now={now} refresh={refresh} />)}
          </ul>
        )}
      </div>
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Receipt items={feed} live={live} total={stats?.paidTotal ?? "0"} count={stats?.paidCount ?? 0} />
      </aside>
      <FundDialog open={funding} onClose={() => setFunding(false)} accountId={account.id} refresh={refresh} />
      <NewAgentDialog open={adding} onClose={() => setAdding(false)} nextRuleId={nextRuleId} refresh={refresh} />
    </div>
  );
}

function AgentTile({ agent, now, refresh }: { agent: AgentView; now: number; refresh: () => Promise<void> }) {
  return (
    <motion.li
      layout="position" data-testid={`agent-${agent.ruleId}`}
      initial={{ opacity: 0, y: 24, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 22 }}
    >
      <Link
        href={`/agents/${encodeURIComponent(agent.id)}`} aria-label={`Agent ${agent.ruleId}`}
        className="block rounded-card transition-transform duration-200 ease-snap hover:-translate-y-1.5 hover:-rotate-1"
      >
        <AgentCard face={cardFace(agent, now)} condition={cardCondition(agent)} />
      </Link>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <div>
          <span data-testid="agent-state" className={`font-semibold ${agent.revoked ? "text-blocked" : ""}`}>{agentState(agent, now)}</span>
          <span data-testid="spent" className="block text-sm text-copy tabular-nums">
            {formatUsdc(agent.spent)} of {formatUsdc(agent.dailyCap)} USDC spent in 24 hours
          </span>
        </div>
        <RevokeButton agent={agent} refresh={refresh} />
      </div>
    </motion.li>
  );
}

function NoAgents({ onAdd }: { onAdd: () => void }) {
  return (
    <button
      type="button" onClick={onAdd}
      className="group flex aspect-[1.586] w-full max-w-md flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-ink p-6 transition-colors hover:bg-floor"
    >
      <Plus size={36} className="transition-transform duration-300 ease-snap group-hover:rotate-90" />
      <span className="text-xl font-semibold">Make your first card</span>
      <span className="max-w-64 text-copy">Pick how much the agent may spend, and where.</span>
    </button>
  );
}
