/** Shapes shared by the agent (writes), the API (stores, serves) and the dashboard (reads). */

export type AttemptStatus = "paid" | "blocked" | "failed";

/** What the agent reports after each try. Amounts are USDC base units as strings. */
export interface AttemptReport {
  account: string;
  ruleId: number;
  endpoint: string;
  payee: string;
  amount: string;
  status: AttemptStatus;
  code?: string;
  reason?: string;
  txHash?: string;
  /** Unix milliseconds. Part of the signed body, so an old report cannot be replayed later. */
  at: number;
}

export interface FeedItem {
  id: string;
  account: string;
  ruleId: number;
  status: AttemptStatus;
  payee: string;
  amount: string;
  /** Known only when the agent reported the call. */
  endpoint: string | null;
  code: string | null;
  reason: string | null;
  txHash: string | null;
  /** True once the indexer saw the transfer on chain. Always false for blocked attempts. */
  onChain: boolean;
  at: number;
}

export interface AgentView {
  id: string;
  account: string;
  ruleId: number;
  publicKey: string;
  dailyCap: string;
  perTxMax: string;
  payees: string[];
  expiresAt: number;
  revoked: boolean;
  paused: boolean;
  spent: string;
  remaining: string;
  addedTx: string | null;
}

export interface AccountView {
  id: string;
  balance: string;
  paused: boolean;
  agents: AgentView[];
}

export interface Stats {
  paidCount: number;
  paidTotal: string;
  blockedCount: number;
  blockedTotal: string;
  agents: number;
}

export const agentId = (account: string, ruleId: number) => `${account}:${ruleId}`;

export function parseAgentId(id: string): { account: string; ruleId: number } | null {
  const match = /^(C[A-Z2-7]{55}):(\d{1,9})$/.exec(id);
  return match ? { account: match[1]!, ruleId: Number(match[2]) } : null;
}

export const AGENT_SIGNATURE_HEADER = "x-agent-signature";
