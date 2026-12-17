import { Keypair } from "@stellar/stellar-sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import type { PaymentRequirements } from "@x402/core/types";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import {
  AGENT_SIGNATURE_HEADER, TESTNET, USDC, createAgentPaymentSigner, explainRefusal,
  type AttemptReport,
} from "@agent-allowance/core";

export interface AgentCredentials {
  policyId: string;
  accountId: string;
  ruleId: number;
  agentSecret: string;
  /** Where attempts are reported. Optional: payments work without it. */
  apiUrl?: string;
}

export type CallResult =
  | { status: "free"; body: unknown }
  | { status: "paid"; body: unknown; amount: bigint; txHash: string }
  | { status: "blocked"; amount: bigint; code: string; reason: string }
  | { status: "failed"; amount: bigint; reason: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? `${error.message} ${error.cause ? messageOf(error.cause) : ""}` : String(error);

/** Calls HTTP APIs and pays x402 paywalls from the owner's smart account, within the agent's limits. */
export class AgentWallet {
  private readonly http: x402HTTPClient;
  private readonly key: Keypair;

  constructor(private readonly credentials: AgentCredentials) {
    this.key = Keypair.fromSecret(credentials.agentSecret);
    this.http = new x402HTTPClient(
      new x402Client()
        .register(TESTNET.caip2, new ExactStellarScheme(createAgentPaymentSigner(credentials)))
        // x402's own client-side limit ($1). Off, because code in the agent is what we do not trust:
        // the policy contract is the limit.
        .setSpendControls(false)
        // Do not even try to pay in another asset. The chain would refuse it anyway.
        .registerPolicy((_version, options) => options.filter((o) => o.asset === USDC.contractId)),
    );
  }

  async get(url: string): Promise<CallResult> {
    const first = await fetch(url);
    if (first.status !== 402) {
      if (!first.ok) throw new Error(`${url} answered ${first.status}`);
      return { status: "free", body: await first.json() };
    }
    const required = this.http.getPaymentRequiredResponse((name) => first.headers.get(name));
    const price = required.accepts.find((o) => o.network === TESTNET.caip2 && o.asset === USDC.contractId);
    if (!price) return { status: "failed", amount: 0n, reason: "Seller does not accept testnet USDC" };

    const result = await this.pay(url, required, price);
    await this.report(url, price, result);
    return result;
  }

  private async pay(
    url: string,
    required: ReturnType<x402HTTPClient["getPaymentRequiredResponse"]>,
    price: PaymentRequirements,
  ): Promise<CallResult> {
    const amount = BigInt(price.amount);
    let payload;
    try {
      // Signs, then simulates with the signature. The policy contract runs here for the first time.
      payload = await this.http.createPaymentPayload(required);
    } catch (error) {
      const message = messageOf(error);
      // `Auth` means the smart account said no. Anything else is a network or seller problem.
      const { policyId, accountId, ruleId } = this.credentials;
      const refusal = message.includes("Error(Auth")
        ? await explainRefusal(policyId, accountId, ruleId, price.payTo, amount)
        : null;
      return refusal
        ? { status: "blocked", amount, ...refusal }
        : { status: "failed", amount, reason: message.split("\n")[0]!.trim() };
    }
    const second = await fetch(url, { headers: this.http.encodePaymentSignatureHeader(payload) });
    const { settleResponse } = await this.http.processPaymentResult(
      payload, (name) => second.headers.get(name), second.status,
    );
    if (second.ok && settleResponse?.success) {
      return { status: "paid", amount, txHash: settleResponse.transaction, body: await second.json() };
    }
    const reason = settleResponse?.errorReason ?? `Seller refused the payment (HTTP ${second.status})`;
    return { status: "failed", amount, reason };
  }

  /** Tell the dashboard what happened. Blocked attempts leave no trace on chain, so this is their only record. */
  private async report(url: string, price: PaymentRequirements, result: CallResult): Promise<void> {
    if (!this.credentials.apiUrl || result.status === "free") return;
    const { pathname, search } = new URL(url);
    const report: AttemptReport = {
      account: this.credentials.accountId,
      ruleId: this.credentials.ruleId,
      endpoint: pathname + search,
      payee: price.payTo,
      amount: price.amount,
      status: result.status,
      at: Date.now(),
      ...(result.status === "paid" ? { txHash: result.txHash } : { reason: result.reason }),
      ...(result.status === "blocked" ? { code: result.code } : {}),
    };
    const body = JSON.stringify(report);
    const signature = Buffer.from(this.key.sign(Buffer.from(body))).toString("base64");
    try {
      const res = await fetch(`${this.credentials.apiUrl}/attempts`, {
        method: "POST",
        headers: { "content-type": "application/json", [AGENT_SIGNATURE_HEADER]: signature },
        body,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) console.warn(`  (report refused: ${res.status} ${await res.text()})`);
    } catch {
      console.warn("  (dashboard API is not reachable, attempt not reported)");
    }
  }
}
