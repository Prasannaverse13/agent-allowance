/**
 * Browser test of the dashboard against testnet. Needs `pnpm demo:start` and Chrome or Edge.
 *
 * A virtual authenticator stands in for the fingerprint reader, so the passkey, its WebAuthn
 * signatures and their on-chain verification are all real.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { ROOT } from "@agent-allowance/core/node";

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

const browser = await launch();
const page = await browser.newPage();
page.setDefaultTimeout(NETWORK_TIMEOUT);
page.on("pageerror", (error) => console.log("[page error]", error.message));
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
try {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  await page.goto("http://localhost:3210");
  await page.getByRole("button", { name: "Create account with passkey" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "passkey account is deployed");

  await page.getByRole("button", { name: "Get 2 test USDC" }).click();
  await page.getByText("2 USDC", { exact: true }).waitFor();
  check(true, "account is funded");

  await page.getByRole("button", { name: "Add agent" }).click();
  await page.getByLabel(/\/weather/).check();
  await page.getByLabel("Daily cap (USDC)").fill("0.02");
  await page.getByLabel("Max per payment (USDC)").fill("0.01");
  await page.getByRole("button", { name: "Create agent" }).click();
  writeFileSync(ENV_FILE, await page.getByTestId("agent-env").innerText());
  await page.getByRole("button", { name: "I saved it" }).click();
  check(await page.getByTestId("agent-state").innerText() === "Active", "agent is added with the passkey");
  await shot(page, "agent-added");

  check(agent().startsWith("PAID"), "exported credentials can pay");
  await page.getByTestId("payment").getByText("Confirmed").waitFor();
  await page.getByTestId("spent").getByText("0.01 USDC of 0.02 USDC").waitFor();
  check(true, "payment shows up live and the spend updates");

  await page.getByRole("button", { name: "Pause all agents" }).click();
  await page.getByRole("button", { name: "Resume all agents" }).waitFor();
  check(agent().includes("All agents are paused"), "paused agent is blocked");
  await page.getByTestId("blocked").getByText("All agents are paused").waitFor();
  check(true, "blocked attempt shows up live");
  await page.getByRole("button", { name: "Resume all agents" }).click();
  await page.getByRole("button", { name: "Pause all agents" }).waitFor();

  await page.getByRole("link", { name: /^Agent \d/ }).click();
  await page.getByRole("button", { name: "Change limits" }).click();
  await page.getByLabel("Max per payment (USDC)").fill("0.005");
  await page.getByRole("button", { name: "Save limits" }).click();
  await page.getByRole("button", { name: "Change limits" }).waitFor();
  check(agent().includes("over the per payment limit"), "changed limits apply");

  await page.reload();
  await page.getByRole("button", { name: "Revoke" }).click();
  await page.getByText("Revoked").first().waitFor();
  check(agent().includes("Agent is revoked"), "session survives a reload and revoke works");
  await page.getByTestId("blocked").getByText("Agent is revoked").waitFor();
  await shot(page, "revoked");

  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("button", { name: "Use existing passkey" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "existing passkey finds the account again");

  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("button", { name: "Open demo account" }).click();
  await page.getByTestId("balance").waitFor();
  check(true, "demo account opens");
  await shot(page, "demo-account");
  console.log("\nAll dashboard checks passed. Screenshots are in .demo/");
} catch (error) {
  await shot(page, "failed");
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
