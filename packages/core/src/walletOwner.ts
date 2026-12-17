import { Address, Contract, Operation, TransactionBuilder, type contract, hash, rpc, xdr } from "@stellar/stellar-sdk";
import { signerToScVal } from "smart-account-kit";
import { Client as SmartAccountClient } from "smart-account-kit-bindings";
import { AccountOwner, ownerDigest, type SendResult } from "./account";
import { buildAuthPayload, withSignature } from "./auth";
import { friendbot } from "./funding";
import { SMART_ACCOUNT, TESTNET } from "./network";

/** The one thing we ask of a wallet. Every Stellar wallet can do it. */
export type SignTransaction = (transactionXdr: string) => Promise<string>;

/** Fixed, so that a wallet address always leads to the same smart account. */
const SALT = hash(new TextEncoder().encode("agent-allowance:account:v1"));
const SIGNATURE_LEDGERS = 60;
/** Time for a person to open their wallet, read and approve. About as long as 60 ledgers. */
const SIGN_SECONDS = 300;

/** The smart account that `walletAddress` deploys, computed without asking the network. */
export function walletAccountId(walletAddress: string): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(new TextEncoder().encode(TESTNET.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
      new xdr.ContractIdPreimageFromAddress({ address: new Address(walletAddress).toScAddress(), salt: SALT }),
    ),
  }));
  return Address.contract(hash(preimage.toXdr())).toString();
}

/**
 * Owner that signs with an ordinary Stellar wallet (Varial, Albedo, LOBSTR, xBull and others).
 *
 * The wallet's address is a delegated signer of the smart account and also the source of each
 * transaction. Signing the transaction therefore covers both, and the wallet never has to sign a
 * separate Soroban authorization entry, which most Stellar wallets cannot do.
 */
export class WalletOwner extends AccountOwner {
  private readonly server: rpc.Server;

  constructor(
    readonly walletAddress: string,
    private readonly signTransaction: SignTransaction,
    rpcUrl: string = TESTNET.rpcUrl,
  ) {
    super(walletAccountId(walletAddress), walletAddress, rpcUrl);
    this.server = new rpc.Server(rpcUrl);
  }

  async isDeployed(): Promise<boolean> {
    const { entries } = await this.server.getLedgerEntries(new Contract(this.accountId).getFootprint());
    return entries.length > 0;
  }

  /** Create the smart account. The wallet signs once and pays the fee. */
  async deploy(): Promise<SendResult> {
    const funded = await this.server.getAccount(this.walletAddress).then(() => true, () => false);
    if (!funded) await friendbot(this.walletAddress);
    const tx = await SmartAccountClient.deploy(
      { signers: [{ tag: "Delegated", values: [this.walletAddress] }], policies: new Map() },
      {
        wasmHash: SMART_ACCOUNT.wasmHash, salt: SALT, rpcUrl: this.rpcUrl, timeoutInSeconds: SIGN_SECONDS,
        networkPassphrase: TESTNET.passphrase, publicKey: this.walletAddress,
      },
    );
    return this.send(tx.built!.toXdr());
  }

  async submit<T>(tx: contract.AssembledTransaction<T>): Promise<SendResult> {
    const operation = tx.built!.operations[0] as Operation.InvokeHostFunction;
    const entry = operation.auth?.[0];
    if (!entry || operation.auth!.length !== 1) throw new Error("Expected one authorization entry");

    const expiration = (await this.server.getLatestLedger()).sequence + SIGNATURE_LEDGERS;
    const { delegatedAuthArgs } = ownerDigest(entry, expiration);
    const accountEntry = withSignature(entry, expiration, buildAuthPayload(
      signerToScVal({ tag: "Delegated", values: [this.walletAddress] }), new Uint8Array(), [SMART_ACCOUNT.ownerRuleId],
    ));
    // The wallet's own approval. "Source account" means the transaction signature is the proof.
    const walletEntry = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({
          contractAddress: new Address(this.accountId).toScAddress(), functionName: "__check_auth", args: delegatedAuthArgs,
        })),
        subInvocations: [],
      }),
    });

    const source = await this.server.getAccount(this.walletAddress);
    const draft = new TransactionBuilder(source, { fee: "10000", networkPassphrase: TESTNET.passphrase })
      .addOperation(Operation.invokeHostFunction({ func: operation.func, auth: [accountEntry, walletEntry] }))
      .setTimeout(SIGN_SECONDS)
      .build();
    return this.send((await this.server.prepareTransaction(draft)).toXdr());
  }

  private async send(unsignedXdr: string): Promise<SendResult> {
    const signed = TransactionBuilder.fromXdr(await this.signTransaction(unsignedXdr), TESTNET.passphrase);
    const sent = await this.server.sendTransaction(signed);
    if (sent.status !== "PENDING") {
      throw new Error(`The network did not accept the transaction (${sent.errorResult?.result.type ?? sent.status})`);
    }
    const result = await this.server.pollTransaction(sent.hash, { attempts: 60 });
    if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction failed: ${sent.hash}`);
    return { hash: sent.hash };
  }
}
