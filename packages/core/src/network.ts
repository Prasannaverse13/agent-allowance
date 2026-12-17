/** Testnet constants. Sources are recorded in docs/SPIKE.md. This project never targets mainnet. */
export const TESTNET = {
  caip2: "stellar:testnet",
  passphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerTx: (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
  explorerContract: (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`,
} as const;

/** Circle's testnet USDC. The issuer is what identifies the asset, never the code alone. */
export const USDC = {
  code: "USDC",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  /** Stellar Asset Contract address derived from code + issuer on testnet. */
  contractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  decimals: 7,
} as const;

/** OpenZeppelin smart account artifacts published on testnet by smart-account-kit (stellar-accounts v0.8.0). */
export const SMART_ACCOUNT = {
  wasmHash: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  webauthnVerifier: "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
  ed25519Verifier: "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4",
  relayerUrl: "https://smart-account-relayer-proxy.sdf-ecosystem.workers.dev",
  /** Rule created by the account constructor. Holds the owner signer. */
  ownerRuleId: 0,
} as const;

const UNIT = 10n ** BigInt(USDC.decimals);

/** "1.25" -> 12500000n. Throws on anything that is not a plain decimal with at most 7 places. */
export function parseUsdc(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(value.trim());
  if (!match) throw new Error(`Invalid USDC amount: "${value}"`);
  return BigInt(match[1]!) * UNIT + BigInt((match[2] ?? "").padEnd(USDC.decimals, "0"));
}

/** 12500000n -> "1.25" */
export function formatUsdc(units: bigint | string | number): string {
  const n = BigInt(units);
  const abs = n < 0n ? -n : n;
  const fraction = (abs % UNIT).toString().padStart(USDC.decimals, "0").replace(/0+$/, "");
  return `${n < 0n ? "-" : ""}${abs / UNIT}${fraction ? `.${fraction}` : ""}`;
}
