/** Local stand-in for a passkey: signs owner actions for the account that `pnpm demo:setup` created. */
import { HeadlessOwner, ownerActions, type AgentLimits } from "@agent-allowance/core";
import { POLICY_ID } from "@/lib/config";
import type { DemoAction, WireLimits } from "@/lib/owner";
import { demoKeys, fail, failFrom, isSameOrigin } from "@/lib/server";

export const dynamic = "force-dynamic";

const parseLimits = (l: WireLimits): AgentLimits => ({
  dailyCap: BigInt(l.dailyCap), perTxMax: BigInt(l.perTxMax), payees: l.payees, expiresAt: l.expiresAt,
});

export function GET() {
  return Response.json({ accountId: demoKeys()?.accountId ?? null });
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return fail(403, "Same-origin JSON requests only");
  const keys = demoKeys();
  if (!keys) return fail(404, "Run pnpm demo:setup first");
  const owner = new HeadlessOwner(keys.accountId, keys.ownerSecret, keys.feePayer);
  const actions = ownerActions(POLICY_ID, keys.accountId);
  try {
    const body = (await req.json()) as DemoAction;
    if (body.action === "add") {
      const policies = new Map([[POLICY_ID, actions.installParams(parseLimits(body.limits))]]);
      return Response.json(await owner.addAgentRule(body.publicKey, body.name, policies));
    }
    const call =
      body.action === "update" ? actions.update(body.ruleId, parseLimits(body.limits))
      : body.action === "revoke" ? actions.revoke(body.ruleId)
      : body.action === "pause" ? actions.pause()
      : body.action === "unpause" ? actions.unpause()
      : null;
    if (!call) return fail(400, "Unknown action");
    return Response.json(await owner.execute(POLICY_ID, call.fn, call.args));
  } catch (error) {
    return failFrom(error);
  }
}
