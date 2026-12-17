/**
 * Spike for PROJECT_SPEC section 6: can x402 be paid from a smart account (C...) by an agent key?
 * Runs against testnet with throwaway keys and prints evidence. Findings live in docs/SPIKE.md.
 */
import { Keypair, rpc } from "@stellar/stellar-sdk";
import { x402Client } from "@x402/core/client";
import { HTTPFacilitatorClient } from "@x402/core/server";
import type { PaymentRequirements } from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme as ClientScheme } from "@x402/stellar/exact/client";
import { ExactStellarScheme as FacilitatorScheme } from "@x402/stellar/exact/facilitator";
import { SmartAccountKit, createSpendingLimitParams } from "smart-account-kit";
import {
  HeadlessOwner, SMART_ACCOUNT, TESTNET, USDC, addUsdcTrustline, buyUsdc, createAgentPaymentSigner,
  friendbot, parseUsdc, sendUsdc, usdcBalance,
} from "@agent-allowance/core";

void x402Client;
const OZ_SPENDING_LIMIT = "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5";
const log = (label: string, value: unknown) => console.log(`${label}:`, value);

const [treasury, payee, facilitator] = [Keypair.random(), Keypair.random(), Keypair.random()];
await Promise.all([treasury, payee, facilitator].map((k) => friendbot(k.publicKey())));
await Promise.all([addUsdcTrustline(treasury), addUsdcTrustline(payee)]);
log("buy USDC on DEX", await buyUsdc(treasury, parseUsdc("5"), "200"));

const ownerKey = Keypair.random();
const { owner, hash } = await HeadlessOwner.deploy(ownerKey.secret(), treasury);
log("smart account", `${owner.accountId} (${hash})`);
log("fund account", await sendUsdc(treasury, owner.accountId, parseUsdc("2")));

const plainAgent = Keypair.random();
const limitedAgent = Keypair.random();
const plain = await owner.addAgentRule(plainAgent.publicKey(), "plain", new Map());
log("agent rule, no policy", plain);
const kit = new SmartAccountKit({
  rpcUrl: TESTNET.rpcUrl, networkPassphrase: TESTNET.passphrase,
  accountWasmHash: SMART_ACCOUNT.wasmHash, webauthnVerifierAddress: SMART_ACCOUNT.webauthnVerifier,
});
const limited = await owner.addAgentRule(limitedAgent.publicKey(), "oz-limit", new Map([
  [OZ_SPENDING_LIMIT, kit.convertPolicyParams("spending_limit", createSpendingLimitParams(parseUsdc("0.5"), 17280))],
]));
log("agent rule, OZ spending limit", limited);

const requirements: PaymentRequirements = {
  scheme: "exact", network: TESTNET.caip2, asset: USDC.contractId, amount: parseUsdc("0.01").toString(),
  payTo: payee.publicKey(), maxTimeoutSeconds: 60, extra: { areFeesSponsored: true },
};
const { apiKey } = (await (await fetch("https://channels.openzeppelin.com/testnet/gen")).json()) as { apiKey: string };
const auth = { Authorization: `Bearer ${apiKey}` };
const facilitators = {
  "x402.org": new HTTPFacilitatorClient({ url: "https://x402.org/facilitator" }),
  "OZ Channels": new HTTPFacilitatorClient({
    url: "https://channels.openzeppelin.com/x402/testnet",
    createAuthHeaders: async () => ({ verify: auth, settle: auth, supported: auth }),
  }),
  "self-hosted": new FacilitatorScheme([createEd25519Signer(facilitator.secret())], { maxTransactionFeeStroops: 5_000_000 }),
};
const server = new rpc.Server(TESTNET.rpcUrl);

for (const [ruleName, agent, ruleId] of [
  ["no policy", plainAgent, plain.ruleId], ["OZ spending limit", limitedAgent, limited.ruleId],
] as const) {
  const scheme = new ClientScheme(createAgentPaymentSigner({
    accountId: owner.accountId, ruleId, agentSecret: agent.secret(),
  }));
  for (const [name, f] of Object.entries(facilitators)) {
    try {
      const payload = { ...(await scheme.createPaymentPayload(2, requirements)), accepted: requirements } as never;
      const { Transaction } = await import("@stellar/stellar-sdk");
      const tx = new Transaction((payload as { payload: { transaction: string } }).payload.transaction, TESTNET.passphrase);
      const sim = await server.simulateTransaction(tx);
      const fee = rpc.Api.isSimulationSuccess(sim) ? sim.minResourceFee : sim.error.slice(0, 200);
      const verify = await f.verify(payload, requirements).catch((e: Error) => ({ error: e.message }));
      const settle = await f.settle(payload, requirements).catch((e: Error) => ({ error: e.message }));
      log(`[${ruleName}] via ${name}`, JSON.stringify({ fee, verify, settle }));
    } catch (e) {
      log(`[${ruleName}] via ${name} threw`, (e as Error).message.slice(0, 400));
    }
  }
}
const over = new ClientScheme(createAgentPaymentSigner({
  accountId: owner.accountId, ruleId: limited.ruleId, agentSecret: limitedAgent.secret(),
}));
await over.createPaymentPayload(2, { ...requirements, amount: parseUsdc("1").toString() })
  .then(() => log("over OZ limit", "UNEXPECTEDLY ALLOWED"))
  .catch((e: Error) => log("over OZ limit", e.message.slice(0, 250)));
log("payee balance", await usdcBalance(payee.publicKey()));
