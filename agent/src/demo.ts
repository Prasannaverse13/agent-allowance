/** Scripted agent. Needs no LLM. Shows payments inside the limits and each way the policy blocks one. */
import { paidApi, walletFromEnv } from "./config";
import { logCall } from "./log";
import type { CallResult } from "./wallet";

const wallet = walletFromEnv();
const once = process.argv.includes("--once");

async function call(path: string): Promise<CallResult> {
  const result = await wallet.get(`${paidApi}${path}`);
  logCall(path, result);
  return result;
}

function expect(result: CallResult, status: CallResult["status"], code?: string) {
  if (result.status === status && (!code || (result.status === "blocked" && result.code === code))) return;
  const reason = "reason" in result ? `: ${result.reason}` : "";
  console.error(`\nExpected ${status}${code ? ` (${code})` : ""} but got ${result.status}${reason}`);
  console.error("If the agent was already used or revoked, run pnpm demo:setup for a fresh one.");
  process.exit(1);
}

if (once) {
  // One call, whatever the outcome. Used after the owner revokes.
  await call("/weather?city=Chennai");
  process.exit(0);
}

console.log('Goal: "Plan my Chennai trip: get weather and news"\n');
expect(await call("/weather?city=Chennai"), "paid");
expect(await call("/news/summary?topic=Chennai"), "paid");
expect(await call("/weather?city=Mahabalipuram"), "paid");

console.log("\nA report that costs more than one payment may:");
expect(await call("/premium/report"), "blocked", "PerTxMaxExceeded");

console.log("\nA seller the owner never approved:");
expect(await call("/rogue/data"), "blocked", "PayeeNotAllowed");

console.log("\nStuck in a loop until the daily cap stops it:");
let last: CallResult;
let calls = 0;
do {
  last = await call("/news/summary?topic=Chennai");
  calls++;
} while (last.status === "paid" && calls < 50);
expect(last, "blocked", "DailyCapExceeded");
