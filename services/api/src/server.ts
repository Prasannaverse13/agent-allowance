import { EventEmitter } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { StrKey, rpc } from "@stellar/stellar-sdk";
import express, { type NextFunction, type Request, type Response } from "express";
import { AGENT_SIGNATURE_HEADER, TESTNET, parseAgentId, type FeedItem } from "@agent-allowance/core";
import { ROOT, agentPolicyDeployment, policyClient } from "@agent-allowance/core/node";
import { Agents } from "./agents";
import { parseReport, signedBy } from "./attempts";
import { Indexer } from "./indexer";
import { Store } from "./store";

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4022);
/** Hosts bind to all interfaces with HOST=0.0.0.0. Locally the API stays on localhost. */
const host = process.env.HOST ?? "localhost";
/** Comma-separated list of dashboard origins allowed to read the API. */
const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3210").split(",").map((o) => o.trim().replace(/\/$/, ""));
const policyId = process.env.AGENT_POLICY_ID || agentPolicyDeployment().contractId;
const POLL_MS = 3000;

mkdirSync(join(ROOT, ".demo"), { recursive: true });
const store = new Store(process.env.API_DB ?? join(ROOT, ".demo/api.sqlite"));
const agents = new Agents(policyClient(policyId), store);

/** `feed` carries a FeedItem, `account` the ID of an account whose agents changed. */
const bus = new EventEmitter<{ feed: [FeedItem]; account: [string] }>().setMaxListeners(0);
const publish = (id: string) => {
  const item = store.feedItem(id);
  if (item && item.ruleId > 0) bus.emit("feed", item);
};
const indexer = new Indexer(new rpc.Server(TESTNET.rpcUrl), store, policyId, {
  payment: publish,
  account: (account) => bus.emit("account", account),
});

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const origin = req.get("origin");
  res.set({ "access-control-allow-origin": origin && webOrigins.includes(origin) ? origin : webOrigins[0]!, vary: "origin" });
  next();
});

/** Undefined if absent, null if present but invalid. */
const accountParam = (value: unknown) =>
  value === undefined ? undefined : typeof value === "string" && StrKey.isValidContract(value) ? value : null;

/** Reads `agent` or `account` from the query string. Null means the request is malformed. */
function scope(req: Request): { account?: string; ruleId?: number } | null {
  if (req.query.agent !== undefined) return parseAgentId(String(req.query.agent));
  const account = accountParam(req.query.account);
  return account === null ? null : { account };
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, policyId, indexer: indexer.status });
});

app.get("/accounts/:id", async (req, res) => {
  const id = accountParam(req.params.id);
  if (!id) return void res.status(400).json({ error: "Not a smart account address" });
  res.json(await agents.account(id));
});

app.get("/agents/:id", async (req, res) => {
  const id = parseAgentId(req.params.id);
  if (!id) return void res.status(400).json({ error: "Agent IDs look like C...:1" });
  const agent = await agents.get(id.account, id.ruleId);
  if (!agent) return void res.status(404).json({ error: "No such agent" });
  res.json(agent);
});

app.get("/payments", (req, res) => {
  const filter = scope(req);
  if (!filter) return void res.status(400).json({ error: "Invalid agent or account" });
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  res.json(store.feed({ ...filter, limit }));
});

app.get("/stats", (req, res) => {
  const filter = scope(req);
  if (!filter) return void res.status(400).json({ error: "Invalid agent or account" });
  res.json(store.stats(filter));
});

app.post("/attempts", express.text({ type: "application/json", limit: "8kb" }), async (req, res) => {
  const body = typeof req.body === "string" ? req.body : "";
  const report = parseReport(body);
  if (!report) return void res.status(400).json({ error: "Malformed or outdated report" });
  const known = store.agents(report.account).find((a) => a.ruleId === report.ruleId)?.publicKey
    ?? (await agents.get(report.account, report.ruleId))?.publicKey;
  if (!known || !signedBy(known, body, req.get(AGENT_SIGNATURE_HEADER))) {
    return void res.status(401).json({ error: "Report is not signed by this agent" });
  }
  const id = store.addAttempt(report);
  if (id) publish(id);
  res.status(201).json({ id });
});

/** Live feed. Events: `feed` (a new or updated item) and `account` (limits or state changed). */
app.get("/stream", (req, res) => {
  const account = accountParam(req.query.account);
  if (!account) return void res.status(400).json({ error: "account is required" });
  res.set({ "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" });
  res.flushHeaders();
  res.write("retry: 2000\n\n");
  const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const onFeed = (item: FeedItem) => { if (item.account === account) send("feed", item); };
  const onAccount = (id: string) => { if (id === account) send("account", { id }); };
  const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 20_000);
  bus.on("feed", onFeed).on("account", onAccount);
  req.on("close", () => {
    clearInterval(heartbeat);
    bus.off("feed", onFeed).off("account", onAccount);
  });
});

app.use((error: Error, _req: Request, res: Response, next: NextFunction) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(502).json({ error: "Could not read from Stellar testnet. Try again." });
});

async function indexForever(): Promise<never> {
  for (;;) {
    await indexer.poll().catch((error: Error) => console.error(`Indexer: ${error.message}. Retrying.`));
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

app.listen(port, host, () => {
  console.log(`api listening on http://${host}:${port}, policy ${policyId}`);
  void indexForever();
});
