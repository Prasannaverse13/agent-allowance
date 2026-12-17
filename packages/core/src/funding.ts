import {
  Asset, BASE_FEE, Horizon, Keypair, Operation, TransactionBuilder, contract, nativeToScVal, scValToNative,
} from "@stellar/stellar-sdk";
import { TESTNET, USDC, formatUsdc } from "./network";

const horizon = () => new Horizon.Server(TESTNET.horizonUrl);
const usdcAsset = new Asset(USDC.code, USDC.issuer);

export async function friendbot(address: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${TESTNET.friendbotUrl}?addr=${encodeURIComponent(address)}`);
    if (res.ok) return;
    const body = await res.text();
    if (body.includes("already funded") || body.includes("op_already_exists")) return;
    if (attempt === 4) throw new Error(`Friendbot failed (${res.status}): ${body.slice(0, 200)}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

async function submitClassic(
  source: Keypair, operations: ReturnType<typeof Operation.changeTrust>[], signers: Keypair[],
): Promise<string> {
  const server = horizon();
  const builder = new TransactionBuilder(await server.loadAccount(source.publicKey()), {
    fee: String(Number(BASE_FEE) * 100), networkPassphrase: TESTNET.passphrase,
  });
  for (const op of operations) builder.addOperation(op);
  const tx = builder.setTimeout(60).build();
  tx.sign(...signers);
  return (await server.submitTransaction(tx)).hash;
}

/** Accounts that receive classic USDC (payees, the treasury) need a trustline to Circle's issuer. */
export function addUsdcTrustline(account: Keypair): Promise<string> {
  return submitClassic(account, [Operation.changeTrust({ asset: usdcAsset })], [account]);
}

/**
 * Swap friendbot XLM for Circle testnet USDC on the testnet DEX. This keeps setup headless:
 * the Circle faucet (https://faucet.circle.com) works too but needs a browser.
 */
export function buyUsdc(account: Keypair, units: bigint, maxXlm: string): Promise<string> {
  return submitClassic(account, [
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(), sendMax: maxXlm, destination: account.publicKey(),
      destAsset: usdcAsset, destAmount: formatUsdc(units), path: [],
    }),
  ], [account]);
}

const usdcCall = (method: string, args: ReturnType<typeof nativeToScVal>[], source?: Keypair) =>
  contract.AssembledTransaction.build<unknown>({
    contractId: USDC.contractId, method, args,
    networkPassphrase: TESTNET.passphrase, rpcUrl: TESTNET.rpcUrl,
    ...(source ? { publicKey: source.publicKey(), ...contract.basicNodeSigner(source, TESTNET.passphrase) } : {}),
    parseResultXdr: (v) => scValToNative(v),
  });


/** Move USDC through its contract, which is how a C... account receives it. */
export async function sendUsdc(from: Keypair, to: string, units: bigint): Promise<string> {
  const tx = await usdcCall("transfer", [
    nativeToScVal(from.publicKey(), { type: "address" }),
    nativeToScVal(to, { type: "address" }),
    nativeToScVal(units, { type: "i128" }),
  ], from);
  return (await tx.signAndSend()).sendTransactionResponse!.hash;
}

export async function usdcBalance(address: string): Promise<bigint> {
  const tx = await usdcCall("balance", [nativeToScVal(address, { type: "address" })]);
  return BigInt(tx.result as bigint);
}
