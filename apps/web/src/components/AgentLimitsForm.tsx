"use client";
import { useState } from "react";
import { useAction } from "@/hooks/useAction";
import type { AgentForm } from "@/hooks/useAddAgent";
import { AgentCard } from "./AgentCard";
import { SellerPicker } from "./SellerPicker";
import { Button, ErrorText, Field, Spinner } from "./ui";

interface Props {
  initial: AgentForm;
  submitLabel: string;
  /** Title and colour of the previewed card. */
  title: string;
  paint: number;
  withName?: boolean;
  onSubmit: (form: AgentForm) => Promise<void>;
}

const numberOr0 = (text: string) => (Number.isFinite(Number(text)) ? Number(text) : 0);

/** Limits on one side, the card they make on the other. */
export function AgentLimitsForm({ initial, submitLabel, title, paint, withName, onSubmit }: Props) {
  const [form, setForm] = useState(initial);
  const { run, pending, error } = useAction(onSubmit);
  const input = (key: Exclude<keyof AgentForm, "payees">) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const cap = numberOr0(form.dailyCap);
  const days = numberOr0(form.expiresInDays);
  const sellers = form.payees.length === 1 ? "one seller" : `${form.payees.length} sellers`;
  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_21rem]" onSubmit={(e) => { e.preventDefault(); void run(form); }}>
      <div className="space-y-5">
        {withName && <Field label="Name" maxLength={20} {...input("name")} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Daily cap" unit="USDC" inputMode="decimal" required {...input("dailyCap")} hint="In any 24 hours" />
          <Field label="Max per payment" unit="USDC" inputMode="decimal" required {...input("perTxMax")} />
        </div>
        <SellerPicker payees={form.payees} onChange={(payees) => setForm({ ...form, payees })} />
        <Field label="Expires in" unit="days" inputMode="decimal" required {...input("expiresInDays")} />
      </div>
      <div className="flex flex-col gap-5 md:self-start">
        <AgentCard face={{
          title, paint, cap, remaining: cap, perTxMax: form.perTxMax || "0",
          expires: days > 0 ? `${Number(days.toFixed(1))}d left` : "No expiry",
        }} />
        <p className="text-lg leading-snug">
          May spend <strong>{form.dailyCap || "0"} USDC a day</strong>, at most <strong>{form.perTxMax || "0"} at a time</strong>,{" "}
          {form.payees.length ? <>only at <strong>{sellers}</strong></> : <strong className="text-blocked">at no seller yet</strong>}.
        </p>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" tone="cta" size="lg" disabled={pending}>
          {pending ? <><Spinner /> Waiting for the network</> : submitLabel}
        </Button>
      </div>
    </form>
  );
}
