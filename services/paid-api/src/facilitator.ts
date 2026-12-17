import { x402Facilitator } from "@x402/core/facilitator";
import { HTTPFacilitatorClient, type FacilitatorClient } from "@x402/core/server";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";
import { TESTNET, requireEnv } from "@agent-allowance/core/node";

/**
 * Hosted facilitators cap the network fee at 50,000 stroops. A smart account payment costs more,
 * because the account, verifier and policy contracts run during authorization. See docs/SPIKE.md.
 */
const MAX_FEE_STROOPS = 20_000_000;

/**
 * By default this server settles its own payments with the official x402 facilitator code. Set
 * FACILITATOR_URL to use a hosted one whose fee ceiling allows smart accounts.
 */
export function createFacilitator(): FacilitatorClient {
  const url = process.env.FACILITATOR_URL;
  if (url) {
    const key = process.env.FACILITATOR_API_KEY;
    const auth: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};
    return new HTTPFacilitatorClient({
      url,
      createAuthHeaders: async () => ({ verify: auth, settle: auth, supported: auth }),
    });
  }
  const signer = createEd25519Signer(requireEnv("FACILITATOR_SECRET"), TESTNET.caip2);
  const facilitator = new x402Facilitator().register(
    TESTNET.caip2,
    new ExactStellarScheme([signer], { maxTransactionFeeStroops: MAX_FEE_STROOPS }),
  );
  return {
    verify: facilitator.verify.bind(facilitator),
    settle: facilitator.settle.bind(facilitator),
    getSupported: async () => facilitator.getSupported() as never,
  };
}
