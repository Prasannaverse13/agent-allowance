/**
 * What if the agent is compromised and skips every check in our code?
 *
 * This signs a 2 USDC payment with the agent key and submits it directly, without simulating it or
 * asking a facilitator. The network itself has to refuse it, so the refusal is a failed transaction
 * that anyone can look up. Run it before the agent's cap is used up.
 */
import {
  Account, Address, Keypair, Operation, TransactionBuilder, nativeToScVal, rpc, xdr,
} from "@stellar/stellar-sdk";
import {
  TESTNET, USDC, createAgentPaymentSigner, parseUsdc, requireEnv, usdcBalance,
} from "@agent-allowance/core/node";

const PER_TX_MAX_EXCEEDED = 4004;
const accountId = requireEnv("SMART_ACCOUNT_ID");
const payee = requireEnv("PAYEE_ADDRESS");
const submitter = Keypair.fromSecret(requireEnv("FEE_PAYER_SECRET"));
const server = new rpc.Server(TESTNET.rpcUrl);
const signer = createAgentPaymentSigner({
  accountId, ruleId: Number(requireEnv("AGENT_RULE_ID")), agentSecret: requireEnv("AGENT_SECRET"),
});

const { sequence } = await server.getLatestLedger();
const nonce = BigInt(Date.now());

/** A signed `transfer` of `amount`. Both calls share a nonce so that they touch the same ledger entries. */
async function signedTransfer(source: Account, amount: bigint) {
  const call = new xdr.InvokeContractArgs({
    contractAddress: new Address(USDC.contractId).toScAddress(),
    functionName: "transfer",
    args: [
      nativeToScVal(accountId, { type: "address" }),
      nativeToScVal(payee, { type: "address" }),
      nativeToScVal(amount, { type: "i128" }),
    ],
  });
  const unsigned = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
      address: new Address(accountId).toScAddress(), nonce, signatureExpirationLedger: 0, signature: xdr.ScVal.scvVoid(),
    })),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call), subInvocations: [],
    }),
  });
  const auth = await signer.authorizeEntry!(unsigned, undefined as never, sequence + 60, TESTNET.passphrase);
  return new TransactionBuilder(source, { fee: "10000", networkPassphrase: TESTNET.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [auth] }))
    .setTimeout(120);
}

const source = await server.getAccount(submitter.publicKey());
const copy = () => new Account(source.accountId(), source.sequenceNumber());

// An allowed payment, simulated but never sent, tells us which ledger entries to declare.
const allowed = await server.simulateTransaction((await signedTransfer(copy(), parseUsdc("0.01"))).build());
if (!rpc.Api.isSimulationSuccess(allowed)) throw new Error(`Agent cannot pay at all: ${allowed.error.split("\n")[0]}`);

const before = await usdcBalance(accountId);
const attack = (await signedTransfer(copy(), parseUsdc("2"))).setSorobanData(allowed.transactionData.build()).build();
attack.sign(submitter);
const sent = await server.sendTransaction(attack);
if (sent.status !== "PENDING") throw new Error(`Not accepted for inclusion: ${sent.status} ${sent.errorResult?.result.type}`);
const result = await server.pollTransaction(sent.hash, { attempts: 60 });
const after = await usdcBalance(accountId);

// The policy's error is in the diagnostics of the failed transaction.
const codes = ("diagnosticEventsXdr" in result ? result.diagnosticEventsXdr ?? [] : []).flatMap(({ event }) =>
  event.body.v0.topics.flatMap((topic) =>
    topic.type === "scvError" && topic.error.type === "sceContract" ? [topic.error.contractCode] : []));
const refusedByPolicy = codes.includes(PER_TX_MAX_EXCEEDED);

console.log("Submitted 2 USDC with the agent key, no checks in between.");
console.log(`Network result: ${result.status}, ${refusedByPolicy ? "refused by AgentPolicy (PerTxMaxExceeded)" : `codes ${codes}`}`);
console.log(`  ${TESTNET.explorerTx(sent.hash)}`);
console.log(`Balance before and after: ${before === after ? "unchanged" : "CHANGED"}`);
if (result.status !== rpc.Api.GetTransactionStatus.FAILED || !refusedByPolicy || before !== after) process.exit(1);
