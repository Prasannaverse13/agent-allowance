import { Address, scValToNative, type xdr } from "@stellar/stellar-sdk";

function addressCredentials(credentials: xdr.SorobanCredentials): xdr.SorobanAddressCredentials | null {
  if (credentials.type === "sorobanCredentialsAddress") return credentials.address;
  if (credentials.type === "sorobanCredentialsAddressV2") return credentials.addressV2;
  return null;
}

/**
 * Context rule that `account` signed under, read from the transaction itself.
 *
 * The policy cannot emit an event during a payment (see docs/SPIKE.md), so this is how a transfer is
 * tied to an agent. It can be trusted: the rule ID is covered by the agent's signature, and the
 * account checked that signature on chain. Returns null if the account did not authorize directly.
 */
export function signingRule(envelope: xdr.TransactionEnvelope, account: string): number | null {
  const inner = envelope.type === "envelopeTypeTxFeeBump" ? envelope.feeBump.tx.innerTx.v1
    : envelope.type === "envelopeTypeTx" ? envelope.v1
    : null;
  for (const operation of inner?.tx.operations ?? []) {
    if (operation.body.type !== "invokeHostFunction") continue;
    for (const entry of operation.body.invokeHostFunctionOp.auth) {
      const credentials = addressCredentials(entry.credentials);
      if (!credentials || Address.fromScAddress(credentials.address).toString() !== account) continue;
      const signature = credentials.signature;
      if (signature.type !== "scvMap") continue;
      const field = signature.map?.find((f) => f.key.type === "scvSymbol" && f.key.sym.toString() === "context_rule_ids");
      const ids = field ? (scValToNative(field.val) as number[]) : [];
      if (ids[0] !== undefined) return ids[0];
    }
  }
  return null;
}
