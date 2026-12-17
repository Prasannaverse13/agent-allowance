/** Owner actions from the command line: pnpm demo:owner revoke | pause | unpause */
import { Keypair } from "@stellar/stellar-sdk";
import { HeadlessOwner, TESTNET, agentPolicyDeployment, ownerActions, requireEnv } from "@agent-allowance/core/node";

const accountId = requireEnv("SMART_ACCOUNT_ID");
const { contractId } = agentPolicyDeployment();
const actions = ownerActions(contractId, accountId);
const calls = {
  revoke: () => actions.revoke(Number(requireEnv("AGENT_RULE_ID"))),
  pause: actions.pause,
  unpause: actions.unpause,
};
const action = process.argv[2] as keyof typeof calls;
if (!(action in calls)) {
  console.error(`Usage: pnpm demo:owner ${Object.keys(calls).join(" | ")}`);
  process.exit(1);
}
const owner = new HeadlessOwner(accountId, requireEnv("OWNER_SECRET"), Keypair.fromSecret(requireEnv("FEE_PAYER_SECRET")));
const { fn, args } = calls[action]();
const { hash } = await owner.execute(contractId, fn, args);
console.log(`${action}: ${TESTNET.explorerTx(hash)}`);
