/**
 * Testnet check of wallet ownership (packages/core/src/walletOwner.ts) with a local key in the place
 * of a wallet extension. Like a real wallet, it only signs transactions.
 */
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import {
  TESTNET, WalletOwner, agentPolicyDeployment, friendbot, ownerActions, parseUsdc, policyClient,
} from "@agent-allowance/core/node";

function check(condition: unknown, message: string) {
  if (!condition) throw new Error(`Failed: ${message}`);
  console.log(`ok  ${message}`);
}
const wallet = (key: Keypair) => async (transactionXdr: string) => {
  const tx = TransactionBuilder.fromXdr(transactionXdr, TESTNET.passphrase);
  tx.sign(key);
  return tx.toXdr();
};

const policyId = agentPolicyDeployment().contractId;
const key = Keypair.random();
const owner = new WalletOwner(key.publicKey(), wallet(key));
check(!(await owner.isDeployed()), "a new wallet has no smart account");
await owner.deploy();
check(await owner.isDeployed(), "the wallet deploys its account at the predicted address");

const actions = ownerActions(policyId, owner.accountId);
const payee = Keypair.random().publicKey();
const { ruleId } = await owner.addAgentRule(Keypair.random().publicKey(), "wallet-bot", new Map([
  [policyId, actions.installParams({
    dailyCap: parseUsdc("1"), perTxMax: parseUsdc("0.5"), payees: [payee], expiresAt: Math.floor(Date.now() / 1000) + 86_400,
  })],
]));
const agent = async () => (await policyClient(policyId).get_agent({ smart_account: owner.accountId, rule_id: ruleId })).result;
check(!(await agent()).revoked, "the wallet adds an agent");

const stranger = Keypair.random();
await friendbot(stranger.publicKey());
const intruder = new WalletOwner(stranger.publicKey(), wallet(stranger));
Object.assign(intruder, { accountId: owner.accountId, client: owner.client });
const { fn, args } = actions.revoke(ruleId);
const refused = await intruder.execute(policyId, fn, args).then(() => false, () => true);
check(refused && !(await agent()).revoked, "another wallet cannot act for this account");

await owner.execute(policyId, fn, args);
check((await agent()).revoked, "the wallet revokes the agent");
