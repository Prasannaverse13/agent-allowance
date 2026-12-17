"use client";
import { useCallback } from "react";
import { TESTNET, type AccountView, type Stats } from "@agent-allowance/core";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { CIRCLE_FAUCET_URL } from "@/lib/config";
import { short, usdc } from "@/lib/format";
import { postJson } from "@/lib/owner";
import { Button, ErrorText, ExternalLink, Section } from "./ui";

export function AccountPanel({ account, stats, refresh }: { account: AccountView; stats: Stats | null; refresh: () => Promise<void> }) {
  const { owner } = useOwner();
  const pause = useAction(useCallback(async () => {
    await owner!.setPaused(!account.paused);
    await refresh();
  }, [owner, account.paused, refresh]));
  const fund = useAction(useCallback(async () => {
    await postJson("/api/fund", { accountId: account.id });
    await refresh();
  }, [account.id, refresh]));

  return (
    <Section
      title="Account"
      actions={
        <Button tone={account.paused ? "default" : "danger"} onClick={() => pause.run()} disabled={pause.pending}>
          {pause.pending ? "Waiting for the network…" : account.paused ? "Resume all agents" : "Pause all agents"}
        </Button>
      }
    >
      {account.paused && <p role="status" className="font-semibold text-red-700">Paused. No agent can spend.</p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><dt className="text-sm">Balance</dt><dd data-testid="balance">{usdc(account.balance)}</dd></div>
        <div><dt className="text-sm">Address</dt><dd><ExternalLink href={TESTNET.explorerContract(account.id)}>{short(account.id)}</ExternalLink></dd></div>
        <div><dt className="text-sm">Spent by agents</dt><dd>{stats ? `${usdc(stats.paidTotal)} in ${stats.paidCount}` : "…"}</dd></div>
        <div><dt className="text-sm">Blocked</dt><dd>{stats ? `${usdc(stats.blockedTotal)} in ${stats.blockedCount}` : "…"}</dd></div>
      </dl>
      <details open={account.balance === "0"}>
        <summary>Add testnet USDC</summary>
        <ol className="ml-5 list-decimal space-y-1 py-2">
          <li>Quickest: <Button onClick={() => fund.run()} disabled={fund.pending}>{fund.pending ? "Sending…" : "Get 2 test USDC"}</Button> from the local demo treasury.</li>
          <li>Or open the <ExternalLink href={CIRCLE_FAUCET_URL}>Circle faucet</ExternalLink>, choose USDC on Stellar Testnet and send it to a wallet you own.</li>
          <li>Then transfer it to <code className="break-all">{account.id}</code></li>
        </ol>
      </details>
      <ErrorText>{pause.error ?? fund.error}</ErrorText>
    </Section>
  );
}
