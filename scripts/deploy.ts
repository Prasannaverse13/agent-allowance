/**
 * Upload and deploy AgentPolicy to testnet, then record it in deployments/testnet.json.
 *
 * The contract has no admin and no constructor, so one deployment serves every smart account.
 * `pnpm demo:setup` uses the recorded one. Run this only after changing the contract.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Address, Keypair, Operation, StrKey, TransactionBuilder, rpc, type xdr } from "@stellar/stellar-sdk";
import { ROOT, TESTNET, friendbot, updateEnvFile } from "@agent-allowance/core/node";

const server = new rpc.Server(TESTNET.rpcUrl);
const wasm = readFileSync(join(ROOT, "contracts/dist/agent_policy.wasm"));
const wasmHash = createHash("sha256").update(wasm).digest();

const deployer = process.env.DEPLOYER_SECRET
  ? Keypair.fromSecret(process.env.DEPLOYER_SECRET)
  : Keypair.random();
updateEnvFile({ DEPLOYER_SECRET: deployer.secret() });
await friendbot(deployer.publicKey());

async function submit(operation: xdr.Operation) {
  const account = await server.getAccount(deployer.publicKey());
  const draft = new TransactionBuilder(account, { fee: "10000", networkPassphrase: TESTNET.passphrase })
    .addOperation(operation).setTimeout(120).build();
  const tx = await server.prepareTransaction(draft);
  console.log(`  fee limit ${(Number(tx.fee) / 1e7).toFixed(2)} XLM`);
  tx.sign(deployer);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`Submission failed: ${sent.status} ${sent.errorResult?.result.type}`);
  const result = await server.pollTransaction(sent.hash, { attempts: 60 });
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${sent.hash} ${result.status}`);
  return { hash: sent.hash, value: result.returnValue };
}

console.log(`Uploading ${wasm.length} bytes (${wasmHash.toString("hex")})`);
const upload = await submit(Operation.uploadContractWasm({ wasm }));
console.log("Creating contract");
const create = await submit(Operation.createCustomContract({
  address: Address.fromString(deployer.publicKey()), wasmHash,
}));
const contractId = Address.fromScVal(create.value!).toString();
if (!StrKey.isValidContract(contractId)) throw new Error(`Unexpected contract ID ${contractId}`);

mkdirSync(join(ROOT, "deployments"), { recursive: true });
writeFileSync(join(ROOT, "deployments/testnet.json"), `${JSON.stringify({
  network: TESTNET.caip2,
  agentPolicy: { contractId, wasmHash: wasmHash.toString("hex"), uploadTx: upload.hash, deployTx: create.hash },
}, null, 2)}\n`);
console.log(`AgentPolicy ${contractId}\n${TESTNET.explorerContract(contractId)}`);
