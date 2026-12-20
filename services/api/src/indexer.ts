import { Address, StrKey, nativeToScVal, rpc, scValToNative, type xdr } from "@stellar/stellar-sdk";
import { SMART_ACCOUNT, USDC } from "@agent-allowance/core";
import { signingRule } from "./attribution";
import { EventSource, type ChainEvent } from "./events";
import type { PaymentRow, Store } from "./store";

export interface IndexerEvents {
  payment: (txHash: string) => void;
  /** Limits or state of something on this account changed. */
  account: (account: string) => void;
}

const DAY_IN_LEDGERS = 17_280;
/** How far back a fresh database starts. Hosts with a disk that resets set a longer BACKFILL_LEDGERS. */
const BACKFILL = Number(process.env.BACKFILL_LEDGERS) || DAY_IN_LEDGERS;
const MAX_RANGE = 5_000;
const CURSOR = "lastLedger";

const symbol = (value: string) => nativeToScVal(value, { type: "symbol" }).toXdr("base64");
const address = (value: string) => new Address(value).toScVal().toXdr("base64");

export class Indexer {
  private readonly events: EventSource;

  constructor(
    private readonly server: rpc.Server,
    private readonly store: Store,
    private readonly policyId: string,
    private readonly notify: IndexerEvents,
  ) {
    this.events = new EventSource(server);
  }

  get status() {
    return { lastLedger: Number(this.store.getMeta(CURSOR) ?? 0), method: this.events.method };
  }

  /** Index everything up to the latest ledger. */
  async poll(): Promise<void> {
    const { sequence: latest } = await this.server.getLatestLedger();
    const saved = this.store.getMeta(CURSOR);
    const { oldestLedger } = await this.server.getHealth();
    let from = Math.max(saved ? Number(saved) + 1 : latest - BACKFILL, oldestLedger + 1);
    while (from <= latest) {
      const to = Math.min(from + MAX_RANGE - 1, latest);
      await this.indexRange(from, to);
      from = to + 1;
    }
  }

  private async indexRange(from: number, to: number): Promise<void> {
    const changed = new Set<string>();
    const policyEvents = await this.events.range([{ contractId: this.policyId }], from, to);
    this.store.transaction(() => policyEvents.forEach((e) => changed.add(this.applyPolicyEvent(e))));

    // After the policy events, so that an agent added in this range has its payments indexed too.
    const filters = this.store.accounts().map((account) => ({
      contractId: USDC.contractId, topics: [symbol("transfer"), address(account)],
    }));
    const payments: PaymentRow[] = [];
    for (const event of await this.events.range(filters, from, to)) {
      const payment = await this.toPayment(event);
      if (payment) payments.push(payment);
    }

    const added: string[] = [];
    this.store.transaction(() => {
      for (const payment of payments) if (this.store.addPayment(payment)) added.push(payment.txHash);
      this.store.setMeta(CURSOR, String(to));
    });
    changed.forEach(this.notify.account);
    added.forEach(this.notify.payment);
  }

  /** Returns the account the event belongs to. */
  private applyPolicyEvent(event: ChainEvent): string {
    const [name, account, ruleId] = event.topic.map((t) => scValToNative(t)) as [string, string, number];
    if (name === "agent_added") {
      const { signer } = scValToNative(event.value) as { signer: [string, string, Uint8Array?] };
      const [kind, value, publicKey] = signer;
      this.store.addAgent({
        account, ruleId, addedTx: event.txHash,
        publicKey: kind === "External" && publicKey?.length === 32 ? StrKey.encodeEd25519PublicKey(publicKey) : value,
      });
    } else if (name === "agent_removed") {
      this.store.removeAgent(account, ruleId);
    }
    return account;
  }

  private async toPayment(event: ChainEvent): Promise<PaymentRow | null> {
    const [, account, payee] = event.topic.map((t) => scValToNative(t)) as [string, string, string];
    const tx = await this.server.getTransaction(event.txHash);
    // Nothing is skipped silently: an RPC node that lags behind makes this poll fail and run again.
    if (tx.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${event.txHash} is ${tx.status}`);
    return {
      txHash: event.txHash, account, payee,
      ruleId: signingRule(tx.envelopeXdr, account) ?? SMART_ACCOUNT.ownerRuleId,
      amount: transferAmount(event.value).toString(),
      ledger: event.ledger, at: event.at,
    };
  }
}

/** The data of a `transfer` event is the amount, or a map with the amount and a muxed ID. */
function transferAmount(value: xdr.ScVal): bigint {
  const data = scValToNative(value) as bigint | { amount: bigint };
  return typeof data === "bigint" ? data : data.amount;
}
