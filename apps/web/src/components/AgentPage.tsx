"use client";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { TESTNET, formatUsdc, type AgentView } from "@agent-allowance/core";
import { toLimits, type AgentForm } from "@/hooks/useAddAgent";
import { useNow } from "@/hooks/useNow";
import { useOwner } from "@/hooks/useOwner";
import { agentState } from "@/lib/agentState";
import { cardCondition, cardFace } from "@/lib/cardFace";
import { timeLeft } from "@/lib/format";
import { AgentCard } from "./AgentCard";
import { AgentLimitsForm } from "./AgentLimitsForm";
import type { LoadedAccount } from "./AppShell";
import { Receipt } from "./Receipt";
import { RevokeButton } from "./RevokeButton";
import { Button, Dialog, ExternalLink } from "./ui";

const toForm = (agent: AgentView, now: number): AgentForm => ({
  name: "",
  dailyCap: formatUsdc(agent.dailyCap),
  perTxMax: formatUsdc(agent.perTxMax),
  payees: agent.payees,
  expiresInDays: Math.max((agent.expiresAt - now / 1000) / 86_400, 1).toFixed(2),
});

export function AgentPage({ agent, data }: { agent: AgentView; data: LoadedAccount }) {
  const now = useNow();
  const { owner } = useOwner();
  const [editing, setEditing] = useState(false);
  const { refresh } = data;
  const save = useCallback(async (form: AgentForm) => {
    await owner!.updateAgent(agent.ruleId, toLimits(form));
    setEditing(false);
    await refresh();
  }, [owner, agent.ruleId, refresh]);
  const items = data.feed.filter((i) => i.ruleId === agent.ruleId);
  const paid = items.filter((i) => i.status === "paid");
  const left = timeLeft(agent.expiresAt, now);

  return (
    <div className="pt-2">
      <Link href="/" className="inline-flex items-center gap-2 py-2 font-medium underline-offset-4 hover:underline"><ArrowLeft size={18} /> All agents</Link>
      <div className="mt-4 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div>
          <div className="max-w-xl"><AgentCard face={cardFace(agent, now)} condition={cardCondition(agent)} /></div>
          <div className="mt-10 flex max-w-xl flex-wrap items-center gap-3">
            <span data-testid="agent-state" className={`mr-auto text-2xl font-semibold ${agent.revoked ? "text-blocked" : ""}`}>{agentState(agent, now)}</span>
            {!agent.revoked && <Button onClick={() => setEditing(true)}><SlidersHorizontal size={18} /> Change limits</Button>}
            <RevokeButton agent={agent} refresh={refresh} />
          </div>
          <dl className="mt-8 divide-y-2 divide-floor border-y-2 border-floor">
            <Detail label="Spent in 24 hours"><span data-testid="spent" className="tabular-nums">{formatUsdc(agent.spent)} of {formatUsdc(agent.dailyCap)} USDC</span></Detail>
            <Detail label="Max per payment">{formatUsdc(agent.perTxMax)} USDC</Detail>
            <Detail label="Key expires"><span className="tabular-nums">{left === "Expired" ? left : `In ${left}`}</span></Detail>
            <Detail label="May pay">
              <ul>{agent.payees.map((payee) => <li key={payee} className="font-mono text-sm leading-6 break-all">{payee}</li>)}</ul>
            </Detail>
            <Detail label="Public key"><span className="font-mono text-sm break-all">{agent.publicKey}</span></Detail>
            {agent.addedTx && (
              <Detail label="Added in"><ExternalLink href={TESTNET.explorerTx(agent.addedTx)} className="font-mono text-sm">{agent.addedTx.slice(0, 12)}</ExternalLink></Detail>
            )}
          </dl>
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Receipt items={items} live={data.live} count={paid.length} total={paid.reduce((sum, i) => sum + BigInt(i.amount), 0n).toString()} />
        </aside>
      </div>
      <Dialog open={editing} onClose={() => setEditing(false)} title="Change limits" wide>
        <AgentLimitsForm initial={toForm(agent, now)} title={`Agent ${agent.ruleId}`} paint={agent.ruleId - 1} submitLabel="Save limits" onSubmit={save} />
      </Dialog>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3.5 sm:grid-cols-[11rem_1fr]">
      <dt className="text-copy">{label}</dt><dd className="min-w-0 font-medium">{children}</dd>
    </div>
  );
}
