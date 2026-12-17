"use client";
import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { TESTNET, formatUsdc, type FeedItem } from "@agent-allowance/core";
import { short, time } from "@/lib/format";

const FILTERS = { all: "All", paid: "Paid", blocked: "Blocked" } as const;
type Filter = keyof typeof FILTERS;
const PAGE = 12;

/** Live activity, newest first, printed like a till receipt. */
export function Receipt({ items, live, total, count }: { items: FeedItem[]; live: boolean; total: string; count: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const shown = items.filter((i) => filter === "all" || (filter === "blocked" ? i.status === "blocked" : i.status !== "blocked"));
  return (
    <section aria-label="Activity" className="receipt bg-floor px-5 pt-5 pb-9 font-mono text-[0.9375rem]">
      <div className="flex items-center justify-between">
        <h2 className="font-sans text-2xl font-semibold">Activity</h2>
        <span role="status" className="flex items-center gap-2 text-sm">
          <span className={`size-2.5 rounded-full ${live ? "bg-paid" : "animate-pulse bg-copy"}`} />{live ? "Live" : "Reconnecting"}
        </span>
      </div>
      <div className="mt-4 flex gap-1" role="group" aria-label="Filter activity">
        {(Object.keys(FILTERS) as Filter[]).map((key) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className="relative rounded-full px-3.5 py-1.5 font-sans font-medium">
            {filter === key && <motion.span layoutId="receipt-filter" className="absolute inset-0 rounded-full bg-ink" />}
            <span className={`relative transition-colors ${filter === key ? "text-paper" : ""}`}>{FILTERS[key]}</span>
          </button>
        ))}
      </div>
      <Dashes />
      {shown.length === 0 && <p className="py-6 text-copy">{filter === "blocked" ? "Nothing blocked." : "No payments yet. They print here as they happen."}</p>}
      <ul>
        <AnimatePresence initial={false} mode="popLayout">
          {shown.slice(0, limit).map((item) => <Line key={item.id} item={item} />)}
        </AnimatePresence>
      </ul>
      {shown.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className="mt-2 underline underline-offset-4">Show {Math.min(PAGE, shown.length - limit)} older</button>}
      <Dashes />
      <p className="flex justify-between font-semibold"><span>{count} paid</span><span>{formatUsdc(total)} USDC</span></p>
    </section>
  );
}

function Line({ item }: { item: FeedItem }) {
  const blocked = item.status === "blocked";
  return (
    <motion.li
      layout="position" data-testid={blocked ? "blocked" : "payment"}
      initial={{ opacity: 0, y: -28 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="border-b border-dashed border-rule py-2.5 last:border-0"
    >
      <div className="flex justify-between gap-3">
        <span className="min-w-0 truncate">{item.endpoint ?? short(item.payee)}</span>
        <span className={`shrink-0 tabular-nums ${blocked ? "text-blocked line-through" : ""}`}>{formatUsdc(item.amount)}</span>
      </div>
      <div className="mt-0.5 flex justify-between gap-3 text-[0.8125rem] text-copy">
        <span className="tabular-nums">{time(item.at)}</span>
        {blocked ? <motion.span initial={{ scale: 1.5, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 20 }} className="text-right font-semibold text-blocked">{item.reason}</motion.span>
          : item.status === "failed" ? <span className="text-right">Failed: {item.reason}</span>
          : <a href={TESTNET.explorerTx(item.txHash!)} target="_blank" rel="noreferrer" className="flex items-center gap-0.5 hover:text-ink">
              <span className="font-semibold text-paid">{item.onChain ? "Confirmed" : "Settling"}</span>&nbsp;{item.txHash!.slice(0, 6)}<ArrowUpRight size={14} />
            </a>}
      </div>
    </motion.li>
  );
}

const Dashes = () => <div aria-hidden className="my-3 border-t-2 border-dashed border-ink/40" />;
