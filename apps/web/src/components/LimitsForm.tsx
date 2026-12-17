"use client";
import { useState, type ReactNode } from "react";
import { useAction } from "@/hooks/useAction";
import type { AgentForm } from "@/hooks/useAddAgent";
import { PayeePicker } from "./PayeePicker";
import { Button, ErrorText, Field } from "./ui";

interface Props {
  initial: AgentForm;
  submitLabel: string;
  withName?: boolean;
  onSubmit: (form: AgentForm) => Promise<void>;
  extra?: ReactNode;
}

export function LimitsForm({ initial, submitLabel, withName, onSubmit, extra }: Props) {
  const [form, setForm] = useState(initial);
  const { run, pending, error } = useAction(onSubmit);
  const input = (key: Exclude<keyof AgentForm, "payees">) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <form className="max-w-lg space-y-3" onSubmit={(e) => { e.preventDefault(); void run(form); }}>
      {withName && <Field label="Name" maxLength={20} {...input("name")} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Daily cap (USDC)" inputMode="decimal" required {...input("dailyCap")} hint="Any 24 hours" />
        <Field label="Max per payment (USDC)" inputMode="decimal" required {...input("perTxMax")} />
        <Field label="Expires in (days)" type="number" min="0.01" step="any" required {...input("expiresInDays")} />
      </div>
      <PayeePicker payees={form.payees} onChange={(payees) => setForm({ ...form, payees })} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Waiting for the network…" : submitLabel}</Button>
        {extra}
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
