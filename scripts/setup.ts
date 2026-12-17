/**
 * Prepare the demo on testnet. Reuses the deployed AgentPolicy and creates a fresh smart account and
 * agent each time, so every run starts with a full daily cap.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair, rpc } from "@stellar/stellar-sdk";
import {
  HeadlessOwner, ROOT, TESTNET, addUsdcTrustline, agentPolicyDeployment, buyUsdc, formatUsdc,
  friendbot, ownerActions, parseUsdc, sendUsdc, updateEnvFile, usdcBalance,
} from "@agent-allowance/core/node";

const ACCOUNT_FUNDING = parseUsdc("3");
const LIMITS = { dailyCap: parseUsdc("1"), perTxMax: parseUsdc("0.5") };
const EXPIRES_IN_DAYS = 7;

const policy = agentPolicyDeployment();
const deployed = await new rpc.Server(TESTNET.rpcUrl).getContractWasmByContractId(policy.contractId).catch(() => null);
if (!deployed) {
  throw new Error(`AgentPolicy ${policy.contractId} is not on testnet. After a testnet reset, run "pnpm contract:build && pnpm contract:deploy".`);
}
console.log(`AgentPolicy       ${policy.contractId}`);

/** Load a key from .env or create, fund and store it. */
async function key(name: string, usdc: boolean): Promise<Keypair> {
  const existing = process.env[name];
  if (existing) return Keypair.fromSecret(existing);
  const created = Keypair.random();
  await friendbot(created.publicKey());
  if (usdc) await addUsdcTrustline(created);
  updateEnvFile({ [name]: created.secret() });
  return created;
}

const feePayer = await key("FEE_PAYER_SECRET", true);
await key("FACILITATOR_SECRET", false);
for (const name of ["PAYEE_ADDRESS", "ROGUE_PAYEE_ADDRESS"]) {
  if (process.env[name]) continue;
  const seller = Keypair.random(); // Receives USDC only. Its secret is not needed again.
  await friendbot(seller.publicKey());
  await addUsdcTrustline(seller);
  updateEnvFile({ [name]: seller.publicKey() });
}
const payee = process.env.PAYEE_ADDRESS!;

if (await usdcBalance(feePayer.publicKey()) < ACCOUNT_FUNDING) {
  await buyUsdc(feePayer, ACCOUNT_FUNDING * 3n, "1000");
}

const ownerKey = Keypair.random();
const agentKey = Keypair.random();
const { owner, hash: accountTx } = await HeadlessOwner.deploy(ownerKey.secret(), feePayer);
console.log(`Smart account     ${owner.accountId}`);
const fundingTx = await sendUsdc(feePayer, owner.accountId, ACCOUNT_FUNDING);
console.log(`Funded with       ${formatUsdc(ACCOUNT_FUNDING)} USDC`);

const actions = ownerActions(policy.contractId, owner.accountId);
const { ruleId, hash: agentTx } = await owner.addAgentRule(agentKey.publicKey(), "demo-agent", new Map([
  [policy.contractId, actions.installParams({
    ...LIMITS, payees: [payee], expiresAt: Math.floor(Date.now() / 1000) + EXPIRES_IN_DAYS * 86_400,
  })],
]));
console.log(`Agent             rule ${ruleId}, cap ${formatUsdc(LIMITS.dailyCap)} USDC/day, max ${formatUsdc(LIMITS.perTxMax)} per payment`);

updateEnvFile({
  OWNER_SECRET: ownerKey.secret(),
  SMART_ACCOUNT_ID: owner.accountId,
  AGENT_RULE_ID: String(ruleId),
  AGENT_SECRET: agentKey.secret(),
  PAID_API_URL: process.env.PAID_API_URL || "http://localhost:4021",
  API_URL: process.env.API_URL || "http://localhost:4022",
});
mkdirSync(join(ROOT, ".demo"), { recursive: true });
writeFileSync(join(ROOT, ".demo/setup.json"), JSON.stringify({ accountTx, fundingTx, agentTx }, null, 2));
console.log("\nKeys are in .env (git-ignored).");
