import { StrKey } from "@stellar/stellar-sdk";
import {
  agentId, usdcBalance, type AccountView, type AgentStatus, type AgentView, type PolicyClient,
} from "@agent-allowance/core";
import type { Store } from "./store";

/** Limits and spend come from the contract on every read, so the dashboard never shows stale ones. */
export class Agents {
  constructor(private readonly policy: PolicyClient, private readonly store: Store) {}

  /** Null if the policy does not know this agent. */
  async get(account: string, ruleId: number): Promise<AgentView | null> {
    const tx = await this.policy.get_agent({ smart_account: account, rule_id: ruleId });
    if (tx.simulation && "error" in tx.simulation) {
      if (tx.simulation.error.includes("#4020")) return null; // NotInstalled
      throw new Error(tx.simulation.error.split("\n")[0]);
    }
    return this.toView(account, ruleId, tx.result);
  }

  async account(account: string): Promise<AccountView> {
    const rows = this.store.agents(account).filter((a) => !a.removed);
    const [balance, paused, agents] = await Promise.all([
      usdcBalance(account),
      this.policy.is_paused({ smart_account: account }).then((tx) => tx.result),
      Promise.all(rows.map((a) => this.get(account, a.ruleId))),
    ]);
    return { id: account, balance: balance.toString(), paused, agents: agents.filter((a) => a !== null) };
  }

  private toView(account: string, ruleId: number, status: AgentStatus): AgentView {
    const { signer, config } = status;
    return {
      id: agentId(account, ruleId),
      account,
      ruleId,
      publicKey: signer.tag === "External" && signer.values[1].length === 32
        ? StrKey.encodeEd25519PublicKey(signer.values[1]) : signer.values[0],
      dailyCap: config.daily_cap.toString(),
      perTxMax: config.per_tx_max.toString(),
      payees: config.payees,
      expiresAt: Number(config.expires_at),
      revoked: status.revoked,
      paused: status.paused,
      spent: status.spent_in_window.toString(),
      remaining: status.remaining.toString(),
      addedTx: this.store.agents(account).find((a) => a.ruleId === ruleId)?.addedTx ?? null,
    };
  }
}
