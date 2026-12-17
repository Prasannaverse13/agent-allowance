"use client";
import { Check, Copy, Download } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useState } from "react";
import { useAddAgent, type AgentForm, type NewAgent } from "@/hooks/useAddAgent";
import { AgentCard } from "./AgentCard";
import { AgentLimitsForm } from "./AgentLimitsForm";
import { Button, Dialog } from "./ui";

const DEFAULTS: AgentForm = { name: "research-bot", dailyCap: "1", perTxMax: "0.5", payees: [], expiresInDays: "7" };

interface Props {
  open: boolean;
  onClose: () => void;
  nextRuleId: number;
  refresh: () => Promise<void>;
}

export function NewAgentDialog({ open, onClose, nextRuleId, refresh }: Props) {
  const { add, created, dismiss } = useAddAgent();
  const submit = useCallback(async (form: AgentForm) => {
    await add(form);
    await refresh();
  }, [add, refresh]);
  const close = () => {
    dismiss();
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title={created ? "Your agent has a card" : "New agent"} wide>
      {created ? <Credentials agent={created} onDone={close} /> : (
        <AgentLimitsForm initial={DEFAULTS} title={`Agent ${nextRuleId}`} paint={nextRuleId - 1} submitLabel="Create agent" withName onSubmit={submit} />
      )}
    </Dialog>
  );
}

function Credentials({ agent, onDone }: { agent: NewAgent; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([agent.env], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "agent.env" }).click();
    URL.revokeObjectURL(url);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(agent.env);
    setCopied(true);
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 md:grid-cols-[21rem_minmax(0,1fr)]">
      <motion.div
        initial={{ rotateY: 90, y: 30 }} animate={{ rotateY: 0, y: 0, rotate: -3 }}
        transition={{ type: "spring", stiffness: 130, damping: 13 }} style={{ transformPerspective: 900 }}
      >
        <AgentCard face={agent.face} />
      </motion.div>
      <div className="min-w-0">
        <p className="text-lg"><strong>Save its secret key now.</strong> We do not keep it and cannot show it again.</p>
        <pre data-testid="agent-env" className="mt-4 max-h-56 overflow-auto rounded-2xl bg-ink p-4 font-mono text-sm leading-relaxed text-paper">{agent.env}</pre>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button tone="cta" onClick={download}><Download size={18} /> Download agent.env</Button>
          <Button onClick={copy}>{copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Copied" : "Copy"}</Button>
          <Button onClick={onDone}>I saved it</Button>
        </div>
        <p className="mt-5 text-copy">Put the file in the project folder and run:</p>
        <code className="mt-1 block font-mono text-sm">pnpm agent:demo --env agent.env</code>
      </div>
    </div>
  );
}
