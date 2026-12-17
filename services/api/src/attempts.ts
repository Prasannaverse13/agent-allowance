import { Keypair, StrKey } from "@stellar/stellar-sdk";
import type { AttemptReport, AttemptStatus } from "@agent-allowance/core";

const MAX_AGE_MS = 5 * 60_000;
const STATUSES: AttemptStatus[] = ["paid", "blocked", "failed"];

const text = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max;
const optionalText = (value: unknown, max: number) => value === undefined || text(value, max);

/** Returns the report, or null if the body is not a well-formed recent one. */
export function parseReport(body: string, now = Date.now()): AttemptReport | null {
  let r: Partial<AttemptReport>;
  try {
    r = JSON.parse(body);
  } catch {
    return null;
  }
  const valid =
    r !== null && typeof r === "object" &&
    typeof r.account === "string" && StrKey.isValidContract(r.account) &&
    Number.isInteger(r.ruleId) && r.ruleId! > 0 &&
    text(r.endpoint, 500) &&
    typeof r.payee === "string" && (StrKey.isValidEd25519PublicKey(r.payee) || StrKey.isValidContract(r.payee)) &&
    typeof r.amount === "string" && /^\d{1,30}$/.test(r.amount) &&
    STATUSES.includes(r.status!) &&
    optionalText(r.code, 60) && optionalText(r.reason, 500) &&
    (r.status === "paid" ? /^[0-9a-f]{64}$/.test(r.txHash ?? "") : r.txHash === undefined) &&
    typeof r.at === "number" && Math.abs(now - r.at) <= MAX_AGE_MS;
  return valid ? (r as AttemptReport) : null;
}

/** Only the agent itself may report its attempts: the raw body must be signed with its key. */
export function signedBy(publicKey: string, body: string, signature: string | undefined): boolean {
  if (!signature || !StrKey.isValidEd25519PublicKey(publicKey)) return false;
  try {
    return Keypair.fromPublicKey(publicKey).verify(Buffer.from(body), Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}
