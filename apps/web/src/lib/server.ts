import { Keypair } from "@stellar/stellar-sdk";

/**
 * The server routes sign with local demo keys, so they accept only same-origin JSON requests. A page
 * on another site can neither set this content type without a preflight nor fake the Origin header.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return (
    origin !== null && URL.canParse(origin) && new URL(origin).host === req.headers.get("host") &&
    (req.headers.get("content-type") ?? "").startsWith("application/json")
  );
}

export function demoKeys(): { accountId: string; ownerSecret: string; feePayer: Keypair } | null {
  const { SMART_ACCOUNT_ID, OWNER_SECRET, FEE_PAYER_SECRET } = process.env;
  if (!SMART_ACCOUNT_ID || !OWNER_SECRET || !FEE_PAYER_SECRET) return null;
  return { accountId: SMART_ACCOUNT_ID, ownerSecret: OWNER_SECRET, feePayer: Keypair.fromSecret(FEE_PAYER_SECRET) };
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Contract and network errors are long. The first line says what went wrong. */
export function failFrom(error: unknown): Response {
  console.error(error);
  return fail(502, (error instanceof Error ? error.message : String(error)).split("\n")[0]!.slice(0, 300));
}
