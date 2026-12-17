import { StrKey, type xdr } from "@stellar/stellar-sdk";
import { IndexedDBStorage, SmartAccountKit, createCallContractContext, type TransactionResult } from "smart-account-kit";
import {
  SMART_ACCOUNT, TESTNET, USDC, WalletOwner as WalletAccount, externalEd25519, ownerActions, type AgentLimits,
} from "@agent-allowance/core";
import { POLICY_ID } from "./config";
import { openWallet } from "./wallets";

/**
 * Who controls the smart account. The UI only talks to this interface.
 *
 * - `PasskeyOwner` signs in the browser with Smart Account Kit.
 * - `WalletOwner` asks a Stellar wallet such as Varial or Albedo to sign each action.
 * - `DemoOwner` asks the local Next.js server to sign with the key `pnpm demo:setup` created, so that
 *   the dashboard can control the account that the demo scripts use.
 */
export interface Owner {
  readonly kind: "passkey" | "wallet" | "demo";
  readonly accountId: string;
  /** How the owner signs, for display: "Passkey", "Albedo". */
  readonly label: string;
  /** Returns the new agent's rule ID. */
  addAgent(publicKey: string, name: string, limits: AgentLimits): Promise<number>;
  updateAgent(ruleId: number, limits: AgentLimits): Promise<void>;
  revokeAgent(ruleId: number): Promise<void>;
  setPaused(paused: boolean): Promise<void>;
  disconnect(): Promise<void>;
}

// ---- passkey ----

let kit: SmartAccountKit | undefined;
const getKit = () => (kit ??= new SmartAccountKit({
  rpcUrl: TESTNET.rpcUrl,
  networkPassphrase: TESTNET.passphrase,
  accountWasmHash: SMART_ACCOUNT.wasmHash,
  webauthnVerifierAddress: SMART_ACCOUNT.webauthnVerifier,
  ed25519VerifierAddress: SMART_ACCOUNT.ed25519Verifier,
  relayerUrl: "/api/relay",
  storage: new IndexedDBStorage(),
  rpName: "AgentAllowance",
}));

type AdminTransaction = Parameters<SmartAccountKit["signAndSubmitAdmin"]>[0];

export class PasskeyOwner implements Owner {
  readonly kind = "passkey";
  readonly label = "Passkey";
  private readonly actions;

  private constructor(readonly accountId: string) {
    this.actions = ownerActions(POLICY_ID, accountId);
  }

  static async create(): Promise<PasskeyOwner> {
    const { contractId, submitResult } = await getKit().createWallet("AgentAllowance", "Account owner", { autoSubmit: true });
    if (submitResult && !submitResult.success) throw submitResult.error;
    return new PasskeyOwner(contractId);
  }

  /** `prompt` false restores the last session without showing anything, or returns null. */
  static async connect(prompt: boolean): Promise<PasskeyOwner | null> {
    const result = await getKit().connectWallet({ prompt });
    return result ? new PasskeyOwner(result.contractId) : null;
  }

  /** The owner's passkey is on the rule the account was created with. Never sign under an agent's rule. */
  private async submit(tx: AdminTransaction): Promise<void> {
    const result: TransactionResult = await getKit().signAndSubmitAdmin(tx, {
      resolveContextRuleIds: () => [SMART_ACCOUNT.ownerRuleId],
    });
    if (!result.success) throw result.error;
  }

  private async callPolicy({ fn, args }: { fn: string; args: xdr.ScVal[] }): Promise<void> {
    await this.submit(await getKit().execute(POLICY_ID, fn, args));
  }

  async addAgent(publicKey: string, name: string, limits: AgentLimits): Promise<number> {
    const tx = await getKit().rules.add(
      createCallContractContext(USDC.contractId), name,
      [externalEd25519(publicKey) as never],
      new Map([[POLICY_ID, this.actions.installParams(limits)]]),
    );
    const ruleId = tx.result.id;
    await this.submit(tx);
    return ruleId;
  }
  updateAgent = (ruleId: number, limits: AgentLimits) => this.callPolicy(this.actions.update(ruleId, limits));
  revokeAgent = (ruleId: number) => this.callPolicy(this.actions.revoke(ruleId));
  setPaused = (paused: boolean) => this.callPolicy(paused ? this.actions.pause() : this.actions.unpause());
  disconnect = () => getKit().disconnect();
}

// ---- wallet ----

export type WalletStage = "connecting" | "creating";

export class WalletOwner implements Owner {
  readonly kind = "wallet";
  private readonly actions;

  private constructor(readonly walletId: string, readonly label: string, private readonly account: WalletAccount) {
    this.actions = ownerActions(POLICY_ID, account.accountId);
  }
  get accountId() { return this.account.accountId; }
  get walletAddress() { return this.account.walletAddress; }

  /** Ask for the wallet's address. On first use the wallet also signs the creation of its smart account. */
  static async connect(walletId: string, onStage: (stage: WalletStage) => void): Promise<WalletOwner> {
    onStage("connecting");
    const wallet = await openWallet(walletId);
    const owner = await WalletOwner.restore(walletId, await wallet.getAddress());
    if (!(await owner.account.isDeployed())) {
      onStage("creating");
      await owner.account.deploy();
    }
    return owner;
  }

  /** Reopen a known address without asking the wallet anything. It is asked when there is something to sign. */
  static async restore(walletId: string, address: string): Promise<WalletOwner> {
    const wallet = await openWallet(walletId);
    return new WalletOwner(walletId, wallet.name, new WalletAccount(address, wallet.sign(address)));
  }

  private async callPolicy({ fn, args }: { fn: string; args: xdr.ScVal[] }): Promise<void> {
    await this.account.execute(POLICY_ID, fn, args);
  }
  async addAgent(publicKey: string, name: string, limits: AgentLimits): Promise<number> {
    const policies = new Map([[POLICY_ID, this.actions.installParams(limits)]]);
    return (await this.account.addAgentRule(publicKey, name, policies)).ruleId;
  }
  updateAgent = (ruleId: number, limits: AgentLimits) => this.callPolicy(this.actions.update(ruleId, limits));
  revokeAgent = (ruleId: number) => this.callPolicy(this.actions.revoke(ruleId));
  setPaused = (paused: boolean) => this.callPolicy(paused ? this.actions.pause() : this.actions.unpause());
  disconnect = async () => {};
}

// ---- demo ----

export type DemoAction =
  | { action: "add"; publicKey: string; name: string; limits: WireLimits }
  | { action: "update"; ruleId: number; limits: WireLimits }
  | { action: "revoke"; ruleId: number }
  | { action: "pause" | "unpause" };

/** AgentLimits with JSON-safe amounts. */
export type WireLimits = Omit<AgentLimits, "dailyCap" | "perTxMax"> & { dailyCap: string; perTxMax: string };

const toWire = (limits: AgentLimits): WireLimits =>
  ({ ...limits, dailyCap: limits.dailyCap.toString(), perTxMax: limits.perTxMax.toString() });

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export class DemoOwner implements Owner {
  readonly kind = "demo";
  readonly label = "Demo key";
  private constructor(readonly accountId: string) {}

  /** Null when `pnpm demo:setup` has not been run. */
  static async connect(): Promise<DemoOwner | null> {
    const res = await fetch("/api/demo-owner");
    const { accountId } = res.ok ? await res.json() : { accountId: null };
    return accountId && StrKey.isValidContract(accountId) ? new DemoOwner(accountId) : null;
  }

  private send = <T = void>(action: DemoAction) => postJson<T>("/api/demo-owner", action);

  async addAgent(publicKey: string, name: string, limits: AgentLimits): Promise<number> {
    return (await this.send<{ ruleId: number }>({ action: "add", publicKey, name, limits: toWire(limits) })).ruleId;
  }
  updateAgent = (ruleId: number, limits: AgentLimits) => this.send({ action: "update", ruleId, limits: toWire(limits) });
  revokeAgent = (ruleId: number) => this.send({ action: "revoke", ruleId });
  setPaused = (paused: boolean) => this.send({ action: paused ? "pause" : "unpause" });
  disconnect = async () => {};
}
