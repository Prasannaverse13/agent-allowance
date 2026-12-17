"use client";
import { useCallback, useState } from "react";
import { TESTNET, formatUsdc, type AgentView } from "@agent-allowance/core";
import type { AccountData } from "@/hooks/useAccount";
import { toLimits, type AgentForm } from "@/hooks/useAddAgent";
import { useNow } from "@/hooks/useNow";
import { useOwner } from "@/hooks/useOwner";
import { agentState } from "@/lib/agentState";
import { timeLeft, usdc } from "@/lib/format";
import { BlockedList, PaymentFeed } from "./Feed";
import { LimitsForm } from "./LimitsForm";
import { RevokeButton } from "./RevokeButton";
import { SpendMeter } from "./SpendMeter";
import { Button, ExternalLink, Section } from "./ui";

const toForm = (agent: AgentView, now: number): AgentForm => ({
  name: "",
  dailyCap: formatUsdc(agent.dailyCap),
  perTxMax: formatUsdc(agent.perTxMax),
  payees: agent.payees,
  expiresInDays: Math.max((agent.expiresAt - now / 1000) / 86_400, 1).toFixed(2),
});

export function AgentDetail({ agent, data }: { agent: AgentView; data: AccountData }) {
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

  return (
    <>
      <Section title={`Agent ${agent.ruleId}`} actions={<RevokeButton agent={agent} refresh={refresh} />}>
        <SpendMeter agent={agent} />
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt className="text-sm">State</dt><dd>{agentState(agent, now)}</dd></div>
          <div><dt className="text-sm">Max per payment</dt><dd>{usdc(agent.perTxMax)}</dd></div>
          <div><dt className="text-sm">Expires in</dt><dd>{timeLeft(agent.expiresAt, now)}</dd></div>
        </dl>
        <div>
          <h3 className="text-sm">Allowed payees</h3>
          <ul>{agent.payees.map((payee) => <li key={payee} className="break-all text-sm">{payee}</li>)}</ul>
        </div>
        <p className="break-all text-sm">Public key: {agent.publicKey}</p>
        {agent.addedTx && <p className="text-sm"><ExternalLink href={TESTNET.explorerTx(agent.addedTx)}>Transaction that added this agent</ExternalLink></p>}
        {!agent.revoked && (editing
          ? <LimitsForm initial={toForm(agent, now)} submitLabel="Save limits" onSubmit={save} extra={<Button onClick={() => setEditing(false)}>Cancel</Button>} />
          : <Button onClick={() => setEditing(true)}>Change limits</Button>)}
      </Section>
      <PaymentFeed items={items} live={data.live} />
      <BlockedList items={items} />
    </>
  );
}
