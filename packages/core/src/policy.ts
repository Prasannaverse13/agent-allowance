import { AgentPolicyError, Client, type AgentConfig, type AgentStatus } from "@agent-allowance/policy-client";
import { TESTNET } from "./network";

export type { AgentConfig, AgentStatus };
export type PolicyClient = Client;

export function policyClient(contractId: string, rpcUrl: string = TESTNET.rpcUrl): Client {
  return new Client({ contractId, rpcUrl, networkPassphrase: TESTNET.passphrase });
}

const REASONS: Record<string, string> = {
  AgentRevoked: "Agent is revoked",
  AccountPaused: "All agents are paused",
  AgentExpired: "Agent key has expired",
  PayeeNotAllowed: "Payee is not on the allowlist",
  PerTxMaxExceeded: "Amount is over the per payment limit",
  DailyCapExceeded: "Daily cap reached",
  InvalidAmount: "Amount must be positive",
  OnlyTransferAllowed: "Agent may only transfer USDC",
  AgentSignatureMissing: "Payment was not signed by the agent key",
  NotInstalled: "Agent does not exist",
};

export interface PolicyRefusal {
  code: number;
  name: string;
  reason: string;
}

/** Find an AgentPolicy error (4000s) in a failed simulation or transaction message. */
export function decodePolicyRefusal(message: string): PolicyRefusal | null {
  for (const [, digits] of message.matchAll(/Error\(Contract, #(\d+)\)/g)) {
    const code = Number(digits);
    const name = (AgentPolicyError as Record<number, { message: string }>)[code]?.message;
    if (name) return { code, name, reason: REASONS[name] ?? name };
  }
  return null;
}
