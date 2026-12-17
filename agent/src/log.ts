import { TESTNET, formatUsdc } from "@agent-allowance/core";
import type { CallResult } from "./wallet";

export function logCall(path: string, result: CallResult): void {
  const price = result.status === "free" ? "free" : `${formatUsdc(result.amount)} USDC`;
  const detail = result.status === "paid" ? TESTNET.explorerTx(result.txHash)
    : result.status === "free" ? "" : result.reason;
  console.log(`${result.status.toUpperCase().padEnd(8)}${path.padEnd(28)} ${price.padEnd(12)}${detail}`);
}
