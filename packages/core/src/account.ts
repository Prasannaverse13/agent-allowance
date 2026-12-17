import { Keypair, contract, type xdr } from "@stellar/stellar-sdk";
import {
  Ed25519Signer,
  KNOWN_AUTH_DIGEST_SCHEMES,
  computeEntryAuthDigest,
  createCallContractContext,
  signerToScVal,
} from "smart-account-kit";
import { Client as SmartAccountClient } from "smart-account-kit-bindings";
import { SMART_ACCOUNT, TESTNET, USDC } from "./network";
import { buildAuthPayload, withSignature } from "./auth";

export type SendResult = { hash: string };
type Assembled<T> = contract.AssembledTransaction<T>;

const OWNER_RULE = [SMART_ACCOUNT.ownerRuleId];
const scheme = KNOWN_AUTH_DIGEST_SCHEMES[SMART_ACCOUNT.wasmHash]!;

/** What the owner has to sign to authorize `entry`. */
export const ownerDigest = (entry: xdr.SorobanAuthorizationEntry, expiration: number) =>
  computeEntryAuthDigest(TESTNET.passphrase, entry, expiration, OWNER_RULE, scheme);

/** An Ed25519 key used as an OZ `External` signer. `address` is only a readable form of the public key. */
export function ed25519Signer(secret: string): Ed25519Signer {
  return Ed25519Signer.fromSecret(secret, SMART_ACCOUNT.ed25519Verifier);
}

/** On-chain signer value for a public key (G...), without needing its secret. */
export function externalEd25519(publicKey: string) {
  return {
    tag: "External" as const,
    values: [SMART_ACCOUNT.ed25519Verifier, Keypair.fromPublicKey(publicKey).rawPublicKey()] as const,
  };
}

/** What an owner can do with a smart account, whatever kind of key signs for it. */
export abstract class AccountOwner {
  readonly client: SmartAccountClient;

  /** `source` pays the fees of the account's transactions. */
  constructor(readonly accountId: string, source: string, readonly rpcUrl: string) {
    this.client = new SmartAccountClient({
      contractId: accountId, rpcUrl, networkPassphrase: TESTNET.passphrase, publicKey: source,
    });
  }

  /** Sign the account's auth entry under the owner rule, then submit. */
  abstract submit<T>(tx: Assembled<T>): Promise<SendResult>;

  /**
   * Give `agentPublicKey` its own context rule: it can only authorize calls to the USDC contract,
   * and every call has to pass `policies`.
   */
  async addAgentRule(
    agentPublicKey: string,
    name: string,
    policies: Map<string, xdr.ScVal>,
  ): Promise<SendResult & { ruleId: number }> {
    const tx = await this.client.add_context_rule({
      context_type: createCallContractContext(USDC.contractId),
      name,
      valid_until: null,
      signers: [externalEd25519(agentPublicKey) as never],
      policies: policies as never,
    });
    const ruleId = (tx.result as unknown as { id: number }).id;
    return { ...(await this.submit(tx)), ruleId };
  }

  /** Call another contract with the smart account as the authorizing invoker. */
  async execute(target: string, fn: string, args: xdr.ScVal[]): Promise<SendResult> {
    return this.submit(await this.client.execute({ target, target_fn: fn, target_args: args }));
  }
}

/**
 * Owner that signs with a local Ed25519 key and pays fees from a separate classic account.
 *
 * The dashboard uses a passkey or a wallet instead. This class exists so that setup scripts and the
 * demo can run without a browser.
 */
export class HeadlessOwner extends AccountOwner {
  private readonly signer: Ed25519Signer;

  constructor(
    accountId: string,
    ownerSecret: string,
    private readonly feePayer: Keypair,
    rpcUrl: string = TESTNET.rpcUrl,
  ) {
    super(accountId, feePayer.publicKey(), rpcUrl);
    this.signer = ed25519Signer(ownerSecret);
  }

  static async deploy(
    ownerSecret: string,
    feePayer: Keypair,
    rpcUrl: string = TESTNET.rpcUrl,
  ): Promise<{ owner: HeadlessOwner; hash: string }> {
    const signer = ed25519Signer(ownerSecret);
    const tx = await SmartAccountClient.deploy(
      { signers: [signer.signer], policies: new Map() },
      {
        wasmHash: SMART_ACCOUNT.wasmHash,
        rpcUrl,
        networkPassphrase: TESTNET.passphrase,
        publicKey: feePayer.publicKey(),
        ...contract.basicNodeSigner(feePayer, TESTNET.passphrase),
      },
    );
    const sent = await tx.signAndSend();
    const accountId = (sent.result as unknown as SmartAccountClient).options.contractId;
    return {
      owner: new HeadlessOwner(accountId, ownerSecret, feePayer, rpcUrl),
      hash: sent.sendTransactionResponse!.hash,
    };
  }

  async submit<T>(tx: Assembled<T>): Promise<SendResult> {
    await tx.signAuthEntries({
      address: this.accountId,
      authorizeEntry: (async (entry: xdr.SorobanAuthorizationEntry, _sign: unknown, expiration: number) => {
        const { authDigest } = ownerDigest(entry, expiration);
        return withSignature(entry, expiration, buildAuthPayload(
          signerToScVal(this.signer.signer), this.signer.signAuthDigest(authDigest), OWNER_RULE,
        ));
      }) as never,
    });
    await tx.simulate();
    const sent = await tx.signAndSend(contract.basicNodeSigner(this.feePayer, TESTNET.passphrase));
    return { hash: sent.sendTransactionResponse!.hash };
  }
}
