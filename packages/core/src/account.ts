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
import { buildEd25519AuthPayload, withSignature } from "./auth";

export type SendResult = { hash: string };
type Assembled<T> = contract.AssembledTransaction<T>;

const scheme = KNOWN_AUTH_DIGEST_SCHEMES[SMART_ACCOUNT.wasmHash]!;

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

/**
 * Headless owner of an OpenZeppelin smart account: signs account administration with an
 * Ed25519 owner key and pays fees from a separate classic account.
 *
 * The dashboard uses a passkey through Smart Account Kit instead. This class exists so that
 * setup scripts and the demo can run without a browser.
 */
export class HeadlessOwner {
  readonly signer: Ed25519Signer;
  readonly client: SmartAccountClient;

  constructor(
    readonly accountId: string,
    ownerSecret: string,
    readonly feePayer: Keypair,
    readonly rpcUrl: string = TESTNET.rpcUrl,
  ) {
    this.signer = ed25519Signer(ownerSecret);
    this.client = new SmartAccountClient({
      contractId: accountId,
      rpcUrl,
      networkPassphrase: TESTNET.passphrase,
      publicKey: feePayer.publicKey(),
    });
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

  /** Sign the account's auth entry with the owner key under the owner rule, then submit. */
  async submit<T>(tx: Assembled<T>): Promise<SendResult & { result: T }> {
    await tx.signAuthEntries({
      address: this.accountId,
      authorizeEntry: (async (
        entry: xdr.SorobanAuthorizationEntry,
        _sign: unknown,
        expiration: number,
      ) => {
        const ruleIds = [SMART_ACCOUNT.ownerRuleId];
        const { authDigest } = computeEntryAuthDigest(
          TESTNET.passphrase, entry, expiration, ruleIds, scheme,
        );
        const payload = buildEd25519AuthPayload(
          signerToScVal(this.signer.signer), this.signer.signAuthDigest(authDigest), ruleIds,
        );
        return withSignature(entry, expiration, payload);
      }) as never,
    });
    await tx.simulate();
    const sent = await tx.signAndSend(contract.basicNodeSigner(this.feePayer, TESTNET.passphrase));
    return { hash: sent.sendTransactionResponse!.hash, result: sent.result };
  }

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
    const { hash, result } = await this.submit(tx);
    return { hash, ruleId: (result as unknown as { id: number }).id };
  }

  /** Call another contract with the smart account as the authorizing invoker. */
  async execute(target: string, fn: string, args: xdr.ScVal[]): Promise<SendResult> {
    return this.submit(await this.client.execute({ target, target_fn: fn, target_args: args }));
  }
}
