import { rpc, type xdr } from "@stellar/stellar-sdk";
import { AgentPolicyError, Client, type AgentConfig, type AgentStatus } from "@agent-allowance/policy-client";
import { TESTNET } from "./network";

export type { AgentConfig, AgentStatus };
export type PolicyClient = Client;

export function policyClient(contractId: string, rpcUrl: string = TESTNET.rpcUrl): Client {
  return new Client({ contractId, rpcUrl, networkPassphrase: TESTNET.passphrase });
}

const REASONS: Record<string, string> = {
  AgentRevoked: "Agent is revoked",
  AccountPaused: "All agents are paused",
  AgentExpired: "Agent key has expired",
  PayeeNotAllowed: "Payee is not on the allowlist",
  PerTxMaxExceeded: "Amount is over the per payment limit",
  DailyCapExceeded: "Daily cap reached",
  InvalidAmount: "Amount must be positive",
  OnlyTransferAllowed: "Agent may only transfer USDC",
  AgentSignatureMissing: "Payment was not signed by the agent key",
  NotInstalled: "Agent does not exist",
};

export interface PolicyRefusal {
  /** Error name in the contract, for example `DailyCapExceeded`. */
  code: string;
  reason: string;
}

function decodeRefusal(error: string): PolicyRefusal | null {
  const number = /Error\(Contract, #(\d+)\)/.exec(error)?.[1];
  const code = (AgentPolicyError as Record<string, { message: string }>)[number ?? ""]?.message;
  return code ? { code, reason: REASONS[code] ?? code } : null;
}

/**
 * Ask the policy which limit a payment breaks, or null if it breaks none.
 *
 * When an account refuses a payment, the host reports only `Error(Auth, InvalidAction)`. The
 * contract's `check` runs the same evaluation as `enforce` and returns the exact reason.
 */
export async function explainRefusal(
  policyId: string, accountId: string, ruleId: number, payee: string, amount: bigint,
): Promise<PolicyRefusal | null> {
  const { simulation } = await policyClient(policyId).check({
    smart_account: accountId, rule_id: ruleId, payee, amount,
  });
  return simulation && rpc.Api.isSimulationError(simulation) ? decodeRefusal(simulation.error) : null;
}

export interface AgentLimits {
  dailyCap: bigint;
  perTxMax: bigint;
  payees: string[];
  /** Unix seconds. */
  expiresAt: number;
}

export interface ContractCall {
  fn: string;
  args: xdr.ScVal[];
}

const toConfig = (limits: AgentLimits): AgentConfig => ({
  daily_cap: limits.dailyCap,
  per_tx_max: limits.perTxMax,
  payees: limits.payees,
  expires_at: BigInt(limits.expiresAt),
});

/**
 * Owner actions on the policy, encoded once for both owners: the dashboard (passkey, through Smart
 * Account Kit) and the scripts (Ed25519). Run them with the account's `execute`.
 */
export function ownerActions(policyId: string, accountId: string) {
  const { spec } = policyClient(policyId);
  const call = (fn: string, args: Record<string, unknown>): ContractCall => ({
    fn,
    args: spec.funcArgsToScVals(fn, { smart_account: accountId, ...args }),
  });
  return {
    revoke: (ruleId: number) => call("revoke_agent", { rule_id: ruleId }),
    pause: () => call("pause", {}),
    unpause: () => call("unpause", {}),
    update: (ruleId: number, limits: AgentLimits) =>
      call("update_agent", { rule_id: ruleId, config: toConfig(limits) }),
    /** Value for the `policies` map of `add_context_rule`, which the account passes to `install`. */
    installParams: (limits: AgentLimits) =>
      call("update_agent", { rule_id: 0, config: toConfig(limits) }).args[2]!,
  };
}
