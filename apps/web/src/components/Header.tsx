"use client";
import { Check, ChevronDown, Copy, ExternalLink as ExternalIcon, LogOut, Wallet } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TESTNET } from "@agent-allowance/core";
import { useOwner } from "@/hooks/useOwner";
import { short } from "@/lib/format";
import type { Owner } from "@/lib/owner";
import { Button, Logo } from "./ui";

export function Header({ onConnect }: { onConnect: () => void }) {
  const { owner, restoring } = useOwner();
  return (
    <header className="flex h-20 items-center justify-between gap-3">
      <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
        <Logo /><span className="max-[30rem]:sr-only">AgentAllowance</span>
      </Link>
      <div className="flex items-center gap-4">
        <span className="text-copy max-sm:hidden">Testnet</span>
        {owner ? <AccountMenu owner={owner} /> : !restoring && <Button tone="ink" onClick={onConnect}><Wallet size={18} /> Connect wallet</Button>}
      </div>
    </header>
  );
}

function AccountMenu({ owner }: { owner: Owner }) {
  const { disconnect } = useOwner();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const copy = async () => {
    await navigator.clipboard.writeText(owner.accountId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const leave = async () => {
    await disconnect();
    router.push("/"); // The current page may belong to an agent of the account just left.
  };
  const item = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-medium hover:bg-floor";

  return (
    <div ref={root} className="relative">
      <Button aria-expanded={open} aria-label={`Account ${short(owner.accountId)}`} onClick={() => setOpen(!open)}>
        <span className="size-2.5 rounded-full bg-paid" />
        <span className="font-mono text-sm">{short(owner.accountId)}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown size={18} /></motion.span>
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }}
            className="absolute right-0 z-20 mt-2 w-72 origin-top-right rounded-panel border-2 border-ink bg-paper p-2"
          >
            <p className="px-3 pt-2 pb-3 text-sm text-copy">Signed in with <strong className="font-semibold text-ink">{owner.label}</strong></p>
            <button type="button" className={item} onClick={copy}>
              {copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Copied" : "Copy account address"}
            </button>
            <a className={item} href={TESTNET.explorerContract(owner.accountId)} target="_blank" rel="noreferrer"><ExternalIcon size={18} />View in explorer</a>
            <button type="button" className={`${item} text-blocked`} onClick={leave}><LogOut size={18} />Disconnect</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
