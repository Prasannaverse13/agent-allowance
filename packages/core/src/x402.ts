import { KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from "smart-account-kit";
import type { ClientStellarSigner } from "@x402/stellar";
import type { xdr } from "@stellar/stellar-sdk";
import { SMART_ACCOUNT, TESTNET } from "./network";
import { ed25519Signer } from "./account";

/**
 * x402 client signer that pays from a smart account (C...) with an agent key.
 *
 * The x402 client builds `USDC.transfer(from = smart account, to = payTo, amount)` and asks us
 * to sign the single auth entry. We sign it under the agent's own context rule, so the account
 * runs the AgentPolicy contract before any money moves.
 */
export function createAgentPaymentSigner(opts: {
  accountId: string;
  ruleId: number;
  agentSecret: string;
}): ClientStellarSigner {
  const signer = ed25519Signer(opts.agentSecret);
  return {
    address: opts.accountId,
    signAuthEntry: async () => {
      throw new Error("Raw preimage signing is not valid for smart accounts");
    },
    authorizeEntry: (async (
      entry: xdr.SorobanAuthorizationEntry, _sign: unknown, expiration: number,
    ) =>
      signAuthEntryWithSigners(entry, [signer], {
        networkPassphrase: TESTNET.passphrase,
        authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[SMART_ACCOUNT.wasmHash]!,
        contextRuleIds: [opts.ruleId],
        expiration,
      })) as unknown as ClientStellarSigner["authorizeEntry"],
  };
}
