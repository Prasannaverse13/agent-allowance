/** Captures the real app at 2x for the launch video. Needs `pnpm demo:start` and a demo account with activity. */
import { chromium, type Page } from "playwright-core";
const OUT = new URL("../public/shots/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const shot = async (name: string, page: Page = p, full = false) => { await page.screenshot({ path: `${OUT}${name}.png`, fullPage: full }); console.log("saved", name); };
const scrollTo = (y: number) => p.evaluate((y) => window.scrollTo(0, y), y);

await p.goto("http://localhost:3210"); await p.waitForTimeout(2500);
await shot("landing-hero");
await p.locator("text=You are the agent").scrollIntoViewIfNeeded(); await scrollTo((await p.evaluate(() => window.scrollY)) - 80);
await p.waitForTimeout(3500);
for (const name of ["Weather", "Unknown seller", "Dataset"]) { await p.getByRole("button", { name: new RegExp(`^${name}`) }).click(); await p.waitForTimeout(1600); }
await shot("playground");
await p.locator("text=This agent may spend").scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); await shot("policy-sentence");
await p.locator("text=We tried to cheat").scrollIntoViewIfNeeded(); await p.waitForTimeout(800); await shot("proof");
await scrollTo(0); await p.waitForTimeout(500);
await p.getByRole("button", { name: "Connect wallet" }).click(); await p.getByText("Opens a window").first().waitFor(); await p.waitForTimeout(700); await shot("connect");
await p.getByRole("button", { name: "Open demo account" }).click(); await p.getByTestId("balance").waitFor(); await p.waitForTimeout(3000);
await shot("dashboard");
await p.getByRole("button", { name: "New agent" }).click(); await p.waitForTimeout(800);
await p.getByLabel(/\/weather/).check(); await p.getByLabel("Name").fill("travel-bot");
await p.getByLabel("Daily cap").fill("2"); await p.getByLabel("Max per payment").fill("0.25"); await p.waitForTimeout(900);
await shot("new-agent");
await p.keyboard.press("Escape"); await p.waitForTimeout(500);
await p.getByRole("button", { name: "Revoke", exact: true }).first().click(); await p.waitForTimeout(700); await shot("revoke-dialog");
await p.getByRole("button", { name: "Keep it" }).click(); await p.waitForTimeout(400);
await p.getByRole("link", { name: /^Agent \d/ }).first().click(); await p.getByTestId("agent-state").waitFor(); await p.waitForTimeout(1500); await shot("agent-page");
await p.getByRole("button", { name: "Account C" }).click().catch(() => p.getByRole("button", { name: /^Account C/ }).click()); await p.waitForTimeout(500); await shot("account-menu");
await b.close();
