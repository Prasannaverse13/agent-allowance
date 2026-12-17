/**
 * Fee relayer for passkey accounts. A smart account cannot pay network fees, so this route puts its
 * signed call in a transaction from the local fee account. Speaks the `{ func, auth }` protocol of
 * Smart Account Kit's RelayerClient.
 */
import { Operation, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { TESTNET } from "@agent-allowance/core";
import { demoKeys, fail, failFrom, isSameOrigin } from "@/lib/server";

const server = new rpc.Server(TESTNET.rpcUrl);

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return fail(403, "Same-origin JSON requests only");
  const keys = demoKeys();
  if (!keys) return fail(404, "Run pnpm demo:setup first. It creates the account that pays fees.");
  try {
    const body = (await req.json()) as { func?: unknown; auth?: unknown };
    if (typeof body.func !== "string" || !Array.isArray(body.auth)) return fail(400, "Expected { func, auth }");
    const func = xdr.HostFunction.fromXdr(body.func, "base64");
    const auth = body.auth.map((entry) => xdr.SorobanAuthorizationEntry.fromXdr(String(entry), "base64"));
    // Source account credentials would be authorized by our signature, so a caller could spend from
    // the fee account. Every entry must carry its own signature.
    if (auth.some((entry) => entry.credentials.type === "sorobanCredentialsSourceAccount")) {
      return fail(400, "Source account credentials are not allowed");
    }
    const source = await server.getAccount(keys.feePayer.publicKey());
    const draft = new TransactionBuilder(source, { fee: "10000", networkPassphrase: TESTNET.passphrase })
      .addOperation(Operation.invokeHostFunction({ func, auth }))
      .setTimeout(60)
      .build();
    const tx = await server.prepareTransaction(draft);
    tx.sign(keys.feePayer);
    const sent = await server.sendTransaction(tx);
    if (sent.status !== "PENDING") return fail(502, `Network did not accept the transaction (${sent.status})`);
    return Response.json({ success: true, hash: sent.hash, status: "submitted" });
  } catch (error) {
    return failFrom(error);
  }
}
