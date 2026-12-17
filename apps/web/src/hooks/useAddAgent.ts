"use client";
import { useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import { agentId, parseUsdc, type AgentLimits } from "@agent-allowance/core";
import { agentEnvFile } from "@/lib/agentEnv";
import { useOwner } from "./useOwner";

export interface AgentForm {
  name: string;
  dailyCap: string;
  perTxMax: string;
  payees: string[];
  expiresInDays: string;
}

export function toLimits(form: AgentForm, now = Date.now()): AgentLimits {
  const limits = {
    dailyCap: parseUsdc(form.dailyCap),
    perTxMax: parseUsdc(form.perTxMax),
    payees: form.payees,
    expiresAt: Math.floor(now / 1000 + Number(form.expiresInDays) * 86_400),
  };
  if (limits.perTxMax <= 0n) throw new Error("Max per payment must be more than 0");
  if (limits.perTxMax > limits.dailyCap) throw new Error("Max per payment cannot be over the daily cap");
  if (!limits.payees.length) throw new Error("Allow at least one payee");
  if (!(Number(form.expiresInDays) > 0)) throw new Error("Expiry must be in the future");
  return limits;
}

export interface NewAgent {
  id: string;
  env: string;
}

/** Creates an agent key in the browser and puts its public half on chain. The secret is shown once. */
export function useAddAgent() {
  const { owner } = useOwner();
  const [created, setCreated] = useState<NewAgent | null>(null);

  async function add(form: AgentForm): Promise<void> {
    if (!owner) throw new Error("Connect an account first");
    const limits = toLimits(form);
    const key = Keypair.random();
    const ruleId = await owner.addAgent(key.publicKey(), form.name.trim() || "agent", limits);
    setCreated({
      id: agentId(owner.accountId, ruleId),
      env: agentEnvFile({ accountId: owner.accountId, ruleId, agentSecret: key.secret() }),
    });
  }
  return { add, created, dismiss: () => setCreated(null) };
}
