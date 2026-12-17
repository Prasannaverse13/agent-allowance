/**
 * The whole demo in one command: fresh testnet account, servers, scripted agent, revoke, and one more
 * try that must fail. Leaves the dashboard running. With --exit it stops at the end.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { ENV_FILE, ROOT, TESTNET, agentPolicyDeployment, type FeedItem } from "@agent-allowance/core/node";
import { startServices } from "./services";

const step = (title: string) => console.log(`\n=== ${title} ===\n`);
const run = (dir: string, script: string, ...args: string[]) =>
  execFileSync(process.execPath, [join(ROOT, "node_modules/tsx/dist/cli.mjs"), script, ...args], {
    cwd: join(ROOT, dir), stdio: "inherit", env: { ...process.env, NODE_NO_WARNINGS: "1" },
  });

step("1. Create a smart account and a limited agent on testnet");
run(".", "scripts/setup.ts");
const env = parseEnv(readFileSync(ENV_FILE, "utf8"));
const accountId = env.SMART_ACCOUNT_ID!;
Object.assign(process.env, env); // Child processes would otherwise inherit the previous run's values.

step("2. Start the paid API, the indexer and the dashboard");
const services = await startServices();
console.log('\nWatch it live: http://localhost:3210 (choose "Open demo account")');

step("3. A compromised agent skips our checks and submits straight to the network");
run(".", "scripts/bypass.ts");

step("4. Run the scripted agent");
run("agent", "src/demo.ts");

step("5. Owner revokes the agent, then the agent tries again");
run(".", "scripts/owner.ts", "revoke");
run("agent", "src/demo.ts", "--once");

step("Result");
const feed = (await (await fetch(`http://localhost:4022/payments?account=${accountId}&limit=500`)).json()) as FeedItem[];
const paid = feed.filter((i) => i.status === "paid");
const blocked = feed.filter((i) => i.status === "blocked").reverse();
console.log(`AgentPolicy    ${agentPolicyDeployment().contractId}`);
console.log(`Smart account  ${accountId}`);
console.log(`Paid           ${paid.length} (${paid.filter((i) => i.onChain).length} already indexed from the chain)`);
for (const item of paid.reverse()) console.log(`  ${TESTNET.explorerTx(item.txHash!)}`);
console.log(`Blocked        ${blocked.length}`);
for (const item of blocked) console.log(`  ${item.endpoint}: ${item.reason}`);

const last = blocked.at(-1);
if (last?.code !== "AgentRevoked") {
  console.error(`\nExpected the last attempt to be blocked because the agent is revoked. Got: ${last?.code}`);
  process.exit(1);
}
if (process.argv.includes("--exit")) {
  services.stop();
  process.exit(0);
}
console.log("\nThe dashboard is still running at http://localhost:3210. Stop with Ctrl+C.");
