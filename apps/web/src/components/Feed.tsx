"use client";
import { TESTNET, type FeedItem } from "@agent-allowance/core";
import { short, time, usdc } from "@/lib/format";
import { ExternalLink, Section } from "./ui";

const cell = "border-b border-neutral-200 py-1 pr-3 text-left";

export function PaymentFeed({ items, live }: { items: FeedItem[]; live: boolean }) {
  const payments = items.filter((i) => i.status !== "blocked");
  return (
    <Section title="Payments" actions={<span role="status" className="text-sm">{live ? "Live" : "Reconnecting…"}</span>}>
      {payments.length === 0 ? <p>No payments yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["Time", "Endpoint", "Payee", "Amount", "Status", "Transaction"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>
              {payments.map((item) => (
                <tr key={item.id} data-testid="payment">
                  <td className={cell}>{time(item.at)}</td>
                  <td className={cell}>{item.endpoint ?? "Not reported"}</td>
                  <td className={cell}>{short(item.payee)}</td>
                  <td className={cell}>{usdc(item.amount)}</td>
                  <td className={cell}>{item.status === "failed" ? `Failed: ${item.reason}` : item.onChain ? "Confirmed" : "Settling"}</td>
                  <td className={cell}>{item.txHash && <ExternalLink href={TESTNET.explorerTx(item.txHash)}>{item.txHash.slice(0, 8)}…</ExternalLink>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export function BlockedList({ items }: { items: FeedItem[] }) {
  const blocked = items.filter((i) => i.status === "blocked");
  return (
    <Section title="Blocked attempts">
      <p className="text-sm text-neutral-600">A blocked payment never reaches the ledger. These come from the agent&apos;s own signed reports.</p>
      {blocked.length === 0 ? <p>Nothing blocked.</p> : (
        <ul className="space-y-1">
          {blocked.map((item) => (
            <li key={item.id} data-testid="blocked">
              {time(item.at)} <strong>{item.reason}</strong>: {usdc(item.amount)} to {short(item.payee)} for {item.endpoint}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
