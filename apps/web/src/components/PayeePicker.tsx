"use client";
import { useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { demoSellers, type Seller } from "@/lib/api";
import { short } from "@/lib/format";
import { Button, ErrorText, Field } from "./ui";

const isAddress = (value: string) => StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);

export function PayeePicker({ payees, onChange }: { payees: string[]; onChange: (payees: string[]) => void }) {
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
    <fieldset className="space-y-2">
      <legend className="text-sm">Allowed payees</legend>
      {sellers.map(({ payTo, paths }) => (
        <label key={payTo} className="flex gap-2">
          <input type="checkbox" checked={payees.includes(payTo)} onChange={() => toggle(payTo)} />
          <span>{short(payTo)} <span className="text-sm text-neutral-600">{paths.join(", ")}</span></span>
        </label>
      ))}
      {typed.map((payee) => (
        <label key={payee} className="flex gap-2">
          <input type="checkbox" checked onChange={() => toggle(payee)} />{short(payee)}
        </label>
      ))}
      <div className="flex items-end gap-2">
        <div className="grow"><Field label="Other address" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
        <Button onClick={addTyped} disabled={!address.trim()}>Add</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}
