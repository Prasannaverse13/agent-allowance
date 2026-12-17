import { xdr } from "@stellar/stellar-sdk";

/**
 * Encode the OZ `AuthPayload { context_rule_ids, signers }` for one signer. A delegated signer has no
 * signature bytes here: it authorizes through an entry of its own.
 */
export function buildAuthPayload(
  signer: xdr.ScVal,
  signature: Uint8Array,
  contextRuleIds: number[],
): xdr.ScVal {
  const entry = (key: string, val: xdr.ScVal) =>
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });
  return xdr.ScVal.scvMap([
    entry("context_rule_ids", xdr.ScVal.scvVec(contextRuleIds.map((id) => xdr.ScVal.scvU32(id)))),
    entry("signers", xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: signer, val: xdr.ScVal.scvBytes(signature) }),
    ])),
  ]);
}

/** Return a copy of `entry` carrying `signature`, keeping the credential type it already uses. */
export function withSignature(
  entry: xdr.SorobanAuthorizationEntry,
  signatureExpirationLedger: number,
  signature: xdr.ScVal,
): xdr.SorobanAuthorizationEntry {
  const { credentials, rootInvocation } = entry;
  const fields = (c: xdr.SorobanAddressCredentials) =>
    new xdr.SorobanAddressCredentials({
      address: c.address, nonce: c.nonce, signatureExpirationLedger, signature,
    });
  switch (credentials.type) {
    case "sorobanCredentialsAddress":
      return new xdr.SorobanAuthorizationEntry({
        credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(fields(credentials.address)),
        rootInvocation,
      });
    case "sorobanCredentialsAddressV2":
      return new xdr.SorobanAuthorizationEntry({
        credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(fields(credentials.addressV2)),
        rootInvocation,
      });
    default:
      throw new Error(`Cannot sign ${credentials.type} auth entries`);
  }
}
