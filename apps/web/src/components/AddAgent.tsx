"use client";
import { useCallback, useState } from "react";
import { useAddAgent, type AgentForm, type NewAgent } from "@/hooks/useAddAgent";
import { LimitsForm } from "./LimitsForm";
import { Button, Section } from "./ui";

const DEFAULTS: AgentForm = { name: "research-bot", dailyCap: "1", perTxMax: "0.5", payees: [], expiresInDays: "7" };

export function AddAgent({ refresh }: { refresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const { add, created, dismiss } = useAddAgent();
  const submit = useCallback(async (form: AgentForm) => {
    await add(form);
    setOpen(false);
    await refresh();
  }, [add, refresh]);

  if (created) return <Credentials agent={created} onDone={dismiss} />;
  if (!open) return <Section title="Add an agent"><Button onClick={() => setOpen(true)}>Add agent</Button></Section>;
  return (
    <Section title="Add an agent">
      <p>The agent gets its own key. These limits are checked on chain for every payment it signs.</p>
      <LimitsForm initial={DEFAULTS} submitLabel="Create agent" withName onSubmit={submit} extra={<Button onClick={() => setOpen(false)}>Cancel</Button>} />
    </Section>
  );
}

function Credentials({ agent, onDone }: { agent: NewAgent; onDone: () => void }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([agent.env], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "agent.env" }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <Section title="Save the agent's credentials">
      <p>This is the only time the agent&apos;s secret is shown. Save it as <code>agent.env</code> in the project folder, then run <code>pnpm agent:demo --env agent.env</code></p>
      <pre data-testid="agent-env" className="overflow-x-auto rounded border border-neutral-300 p-3 text-sm">{agent.env}</pre>
      <div className="flex gap-2">
        <Button onClick={download}>Download agent.env</Button>
        <Button onClick={() => navigator.clipboard.writeText(agent.env)}>Copy</Button>
        <Button onClick={onDone}>I saved it</Button>
      </div>
    </Section>
  );
}
