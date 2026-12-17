"use client";
import { Check, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { demoSellers, type Seller } from "@/lib/api";
import { short } from "@/lib/format";
import { Button, ErrorText } from "./ui";

const isAddress = (value: string) => StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);

export function SellerPicker({ payees, onChange }: { payees: string[]; onChange: (payees: string[]) => void }) {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { demoSellers().then(setSellers, () => setSellers([])); }, []);

  const toggle = (payee: string) =>
    onChange(payees.includes(payee) ? payees.filter((p) => p !== payee) : [...payees, payee]);
  const addTyped = () => {
    const value = address.trim();
    if (!isAddress(value)) return setError("Enter a Stellar address that starts with G or C");
    if (!payees.includes(value)) onChange([...payees, value]);
    setAddress("");
    setError(null);
  };
  const typed = payees.filter((p) => !sellers.some((s) => s.payTo === p));

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-semibold">Where it may pay</legend>
      <div className="divide-y-2 divide-floor rounded-2xl border-2 border-ink">
        {sellers.map(({ payTo, paths }) => (
          <Option key={payTo} checked={payees.includes(payTo)} onChange={() => toggle(payTo)} title={paths.join(", ")} note={short(payTo)} />
        ))}
        {typed.map((payee) => <Option key={payee} checked onChange={() => toggle(payee)} title="Added by you" note={short(payee)} />)}
        <div className="flex items-center gap-2 p-2">
          <input
            aria-label="Another seller's address" placeholder="Another address" value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } }}
            className="h-11 min-w-0 grow rounded-xl px-2 font-mono text-sm placeholder:font-sans placeholder:text-base placeholder:text-copy"
          />
          <Button onClick={addTyped} disabled={!address.trim()}><Plus size={18} /> Add</Button>
        </div>
      </div>
      <div className="mt-1.5"><ErrorText>{error}</ErrorText></div>
    </fieldset>
  );
}

function Option({ checked, onChange, title, note }: { checked: boolean; onChange: () => void; title: string; note: string }) {
  return (
    <label className="relative flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 has-focus-visible:outline-3 has-focus-visible:outline-[#1f6feb]">
      <input type="checkbox" checked={checked} onChange={onChange} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-2 border-ink transition-colors ${checked ? "bg-ink text-paper" : ""}`}>
        {checked && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
            <Check size={16} strokeWidth={3} />
          </motion.span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block font-mono text-sm text-copy">{note}</span>
      </span>
    </label>
  );
}
