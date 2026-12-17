/** Local faucet: sends a little testnet USDC from the demo treasury to a new smart account. */
import { StrKey } from "@stellar/stellar-sdk";
import { buyUsdc, parseUsdc, sendUsdc, usdcBalance } from "@agent-allowance/core";
import { demoKeys, fail, failFrom, isSameOrigin } from "@/lib/server";

const AMOUNT = parseUsdc("2");

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return fail(403, "Same-origin JSON requests only");
  const keys = demoKeys();
  if (!keys) return fail(404, "Run pnpm demo:setup first, or use the Circle faucet");
  try {
    const { accountId } = (await req.json()) as { accountId?: string };
    if (!accountId || !StrKey.isValidContract(accountId)) return fail(400, "Not a smart account address");
    if ((await usdcBalance(keys.feePayer.publicKey())) < AMOUNT) await buyUsdc(keys.feePayer, AMOUNT * 3n, "1000");
    return Response.json({ hash: await sendUsdc(keys.feePayer, accountId, AMOUNT) });
  } catch (error) {
    return failFrom(error);
  }
}
