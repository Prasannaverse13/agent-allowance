/**
 * Browser test of the dashboard against testnet. Needs `pnpm demo:start` and Chrome or Edge.
 *
 * A virtual authenticator stands in for the fingerprint reader, and a stub answers for the Varial
 * (Freighter) extension. Only those are stand-ins: every signature and its check on chain is real.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { ROOT, TESTNET } from "@agent-allowance/core/node";

const URL = "http://localhost:3210";
const NETWORK_TIMEOUT = 90_000;
const ENV_FILE = join(ROOT, ".demo/e2e-agent.env");
const shot = (page: Page, name: string) => page.screenshot({ path: join(ROOT, `.demo/e2e-${name}.png`), fullPage: true });

async function launch(): Promise<Browser> {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel });
    } catch { /* try the next one */ }
  }
  throw new Error("Chrome or Edge is required");
}

const agent = (...args: string[]) => execFileSync(process.execPath, [
  join(ROOT, "node_modules/tsx/dist/cli.mjs"), "src/demo.ts", "--env", ".demo/e2e-agent.env", "--once", ...args,
], { cwd: join(ROOT, "agent"), encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" } }).trim();

function check(condition: unknown, message: string) {
  if (!condition) throw new Error(`Failed: ${message}`);
  console.log(`ok  ${message}`);
}

/** Answers the extension's window messages, and signs with a throwaway key. Returns nothing it was not asked. */
const walletKey = Keypair.random();
let signed = 0;
async function stubWallet(page: Page) {
  await page.exposeFunction("stubSign", (xdr: string) => {
    signed++;
    const tx = TransactionBuilder.fromXdr(xdr, TESTNET.passphrase);
    tx.sign(walletKey);
    return tx.toXdr();
  });
  await page.addInitScript((publicKey) => {
    window.addEventListener("message", async ({ data }) => {
      if (data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const answer = data.type === "REQUEST_CONNECTION_STATUS" ? { isConnected: true }
        : data.type === "SUBMIT_TRANSACTION"
          ? { signedTransaction: await (window as unknown as { stubSign: (x: string) => Promise<string> }).stubSign(data.transactionXdr), signerAddress: publicKey }
          : { publicKey };
      window.postMessage({ source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: data.messageId, ...answer }, "*");
    });
  }, walletKey.publicKey());
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await stubWallet(page);
page.setDefaultTimeout(NETWORK_TIMEOUT);
page.on("pageerror", (error) => console.log("[page error]", error.message));
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
try {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  const menu = async (item: string) => {
    await page.getByRole("button", { name: /^Account C/ }).click();
    await page.getByRole("button", { name: item }).click();
  };
  const addFunds = async () => {
    await page.getByRole("button", { name: "Add funds" }).click();
    await page.getByRole("button", { name: "Get 2 test USDC" }).click();
    await page.getByTestId("balance").getByText("2.00").first().waitFor();
  };
  const addAgent = async () => {
    await page.getByRole("button", { name: "New agent" }).click();
    await page.getByLabel(/\/weather/).check();
    await page.getByLabel("Daily cap").fill("0.02");
    await page.getByLabel("Max per payment").fill("0.01");
    await page.getByRole("button", { name: "Create agent" }).click();
    writeFileSync(ENV_FILE, await page.getByTestId("agent-env").innerText());
    await page.waitForTimeout(900);
    await shot(page, "credentials");
    await page.getByRole("button", { name: "I saved it" }).click();
  };
  const revoke = async () => {
    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    await page.getByRole("button", { name: "Revoke agent" }).click();
    await page.getByTestId("agent-state").getByText("Revoked").waitFor();
  };

  await page.goto(URL);
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByText("Opens a window").first().waitFor();
  await shot(page, "connect");
  await page.getByRole("button", { name: "Create account with passkey" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "passkey account is deployed");

  await addFunds();
  check(true, "account is funded");

  await addAgent();
  check(await page.getByTestId("agent-state").innerText() === "Active", "agent is added with the passkey");

  check(agent().startsWith("PAID"), "exported credentials can pay");
  await page.getByTestId("payment").getByText("Confirmed").waitFor();
  await page.getByTestId("spent").getByText("0.01 of 0.02 USDC").waitFor();
  check(true, "payment prints live and the spend updates");

  await page.getByRole("button", { name: "Pause all agents" }).click();
  await page.getByRole("button", { name: "Resume all agents" }).waitFor();
  check(agent().includes("All agents are paused"), "paused agent is blocked");
  await page.getByTestId("blocked").getByText("All agents are paused").waitFor();
  check(true, "blocked attempt prints live");
  await page.waitForTimeout(700);
  await shot(page, "paused");
  await page.getByRole("button", { name: "Resume all agents" }).click();
  await page.getByRole("button", { name: "Pause all agents" }).waitFor();

  await page.getByRole("link", { name: /^Agent \d/ }).click();
  await page.getByRole("button", { name: "Change limits" }).click();
  await page.getByLabel("Max per payment").fill("0.005");
  await page.getByRole("button", { name: "Save limits" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  check(agent().includes("Over the per payment limit"), "changed limits apply");

  await page.reload();
  await revoke();
  check(agent().includes("Agent is revoked"), "session survives a reload and revoke works");
  await page.getByTestId("blocked").getByText("Agent is revoked").waitFor();
  await page.waitForTimeout(800);
  await shot(page, "revoked");

  await menu("Disconnect");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Use existing passkey" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "existing passkey finds the account again");
  await menu("Disconnect");

  // ---- wallet ----
  const connectVarial = async () => {
    await page.getByRole("button", { name: "Connect wallet" }).click();
    await page.getByRole("button", { name: /Varial/ }).click();
    await page.getByTestId("balance").waitFor();
    return page.getByRole("button", { name: /^Account C/ }).getAttribute("aria-label");
  };
  const first = await connectVarial();
  check(signed === 1, "wallet creates its account with one signature");
  await addFunds();
  await addAgent();
  check(signed === 2, "wallet adds an agent with one signature");
  await revoke();
  check(signed === 3 && agent().includes("Agent is revoked"), "wallet revokes the agent");
  await page.reload();
  await page.getByTestId("balance").waitFor();
  await menu("Disconnect");
  check(await connectVarial() === first && signed === 3, "wallet reconnects to the same account without signing");
  await menu("Disconnect");

  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: "Open demo account" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "demo account opens");
  await page.waitForTimeout(1500);
  await shot(page, "demo-account");
  console.log("\nAll dashboard checks passed. Screenshots are in .demo/");
} catch (error) {
  await shot(page, "failed");
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
