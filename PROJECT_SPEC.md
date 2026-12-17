# AgentAllowance: Project Spec for Claude Code

Working name: **AgentAllowance** (rename freely).
Hackathon: Stellar Hacks: Full Orbit (DoraHacks). Deadline Dec 29 2026, 15:00 UTC-5.
Builder: solo dev. This file is the build brief. Read it fully before writing code.

---

## 1. One line pitch

Give an AI agent its own spending key on Stellar, with hard limits enforced on chain. The agent pays for APIs with x402 in USDC. The owner sets a daily cap and an allowlist of payees, watches every payment live, and can revoke the agent in one click.

## 2. Problem

AI agents now pay for APIs (x402 and MPP are live on Stellar mainnet). Today the usual setup is to hand the agent a funded private key. If the agent loops, gets prompt injected, or the key leaks, the whole balance is at risk. There is no simple on chain way to say "this agent may spend at most 5 USDC per day, only to these services".

## 3. Solution

- Owner holds a **smart account** (OpenZeppelin smart account, passkey signer) created with the **Smart Account Kit**.
- Owner adds the agent as a **limited signer** using **delegated auth for smart accounts** (Protocol 27 Zipper) plus **spending limit policies**.
- Policy rules enforced by contracts, not by the agent code:
  - daily cap (rolling 24h or per period)
  - max per payment
  - allowlist of payee addresses (the `payTo` of approved x402 services)
  - expiry time for the agent key
  - instant revoke (kill switch)
- Agent runs a normal task, hits x402 paywalls, and pays from the smart account. Anything outside policy fails on chain.
- Dashboard shows the account, policy, live payment feed, blocked attempts, and a Revoke button.

Why it is new for Stellar: it joins two 2026 features (smart account delegation and x402 agent payments) into one safety product. Market: anyone running paid agents (devs, startups, API sellers who want trusted buyers).

## 4. Target versions (from hackathon Resources tab)

- Network: **testnet**, Protocol 30 "Bell"
- Stellar CLI 30.0.1
- Soroban Rust SDK 30.0.0
- JavaScript SDK (@stellar/stellar-sdk) 17.4.0, Node 22.12+
- Always confirm at https://developers.stellar.org/docs/networks/software-versions

## 5. Docs to read first (in this order)

Connect the Stellar AI tools before coding:
- Raven MCP: `https://raven.stellar.org/mcp` (docs plus live ecosystem data)
- Stellar Skills: https://skills.stellar.org/ and https://github.com/stellar/stellar-dev-skill
- llms.txt: https://developers.stellar.org/llms.txt

Core docs:
- Smart wallets guide: https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets
- Smart Account Kit: https://github.com/stellar/smart-account-kit (passkeys, multiple signers, spending limit policies)
- Delegated auth example contract: https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth
- Protocol 27 Zipper guide: https://stellar.org/blog/foundation-news/stellar-zipper-protocol-27-upgrade-guide
- OpenZeppelin Contracts for Stellar: https://developers.stellar.org/docs/tools/openzeppelin-contracts
- OpenZeppelin Relayer (sponsored fees): https://developers.stellar.org/docs/tools/openzeppelin-relayer
- x402 on Stellar: https://developers.stellar.org/docs/build/agentic-payments/x402
- x402 facilitator: https://developers.stellar.org/docs/build/agentic-payments/x402/built-on-stellar
- Pay for APIs with x402 from CLI: https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402
- Stellar CLI for agents: https://developers.stellar.org/docs/tools/cli/agent-cli
- MPP (optional stretch): https://developers.stellar.org/docs/build/agentic-payments/mpp
- RPC queryEvents: https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/queryEvents
- Scaffold Stellar: https://developers.stellar.org/docs/tools/scaffold-stellar
- Stellar Wallets Kit: https://stellarwalletskit.dev
- Stellar Lab (fund testnet, inspect tx): https://lab.stellar.org
- Fuzzing guide: https://developers.stellar.org/docs/build/guides/testing/fuzzing

Note from organisers: smart account client kits are not audited yet. Keep everything on testnet.

## 6. First check: MUST verify before building

Do not assume. Prove each of these with a tiny script and write the result in `docs/SPIKE.md`, then keep building without waiting:

1. Can an x402 payment on Stellar be paid **from a smart account (C address)** with the agent signing as a delegated or policy limited signer? Check what the x402 client and facilitator expect as payer and how auth entries are signed.
2. Do the Smart Account Kit spending limit policies cover: per period cap, per tx cap, payee allowlist, expiry? Which parts need a custom policy contract?
3. Testnet USDC: issuer address and how to get test USDC. Verify the issuer, not just the asset code.

**Fallback plan if (1) fails:** use a **Vault contract** model.
- Owner deposits USDC into an `AllowanceVault` Soroban contract.
- Agent has its own G account with near zero balance.
- Before each x402 payment the agent calls `vault.draw(amount, payee)`. The vault enforces cap, per tx max, allowlist, expiry and paused flag, then sends funds to the agent account just in time (or directly to the payee if the flow allows).
- Same dashboard and same story. Say clearly in README which model is used.

## 7. Architecture

```
[Owner browser]
   | passkey
   v
[Dashboard web app] ---- Smart Account Kit ----> [Owner Smart Account (C...)]
   |                                                  |  policies:
   | reads events via RPC                             |  - AgentPolicy contract (custom, if needed)
   v                                                  |  - spending limit policy (OZ)
[Indexer / API (Node)] <---- queryEvents -------------+
                                                      ^
[Agent runner (Node TS)] -- signs with agent key -----+
   |  HTTP 402 -> pay -> retry
   v
[Demo paid APIs (x402 server)] ---- facilitator ----> Stellar testnet
```

## 8. Components

### 8.1 Contracts (Rust, Soroban)  `contracts/`

`agent_policy` (custom policy or vault, depending on spike):
- `init(owner, token)`
- `add_agent(agent_key, daily_cap, per_tx_max, payees: Vec<Address>, expires_at)` owner only
- `update_agent(...)` owner only
- `revoke_agent(agent_key)` owner only, takes effect at once
- `pause()` / `unpause()` global kill switch
- check function called on each agent spend: reject if revoked, expired, paused, payee not allowed, amount > per_tx_max, or spent_in_window + amount > daily_cap
- storage: per agent `spent_in_window` and `window_start`, using ledger timestamp
- events: `spend_ok(agent, payee, amount, ts)`, `agent_added`, `agent_updated`, `agent_revoked`, `paused`, `unpaused`
- Note: a blocked spend reverts, so a blocked event will not persist on chain. Log blocked attempts off chain in the agent runner and indexer, and say so in README.

Tests (required, judges score code quality):
- unit tests for every rule (cap, per tx, allowlist, expiry, revoke, pause, window reset)
- one fuzz or property test on the cap math

### 8.2 Demo paid APIs  `services/paid-api/`
Small Node server with x402 protected endpoints, priced in testnet USDC:
- `GET /weather?city=` 0.01 USDC
- `GET /news/summary?topic=` 0.05 USDC
- `GET /premium/report` 2 USDC (shows the per tx cap blocking)
- `GET /rogue/data` 0.01 USDC paid to a payee NOT on the allowlist (shows the allowlist blocking)

### 8.3 Agent runner  `agent/`
- Node TS. Takes a goal like "Plan my Chennai trip: get weather and news".
- Uses an LLM (configurable via env, any OpenAI compatible endpoint) with tools that call the paid APIs.
- x402 client: on 402, build payment, sign with agent key against the owner smart account (or vault draw), retry.
- Logs each attempt (ok or blocked with reason) to the indexer API.
- CLI: `pnpm agent:run "goal text"`.
- Scripted mode with no LLM (`pnpm agent:demo`) so judges can run it without an API key.

### 8.4 Indexer / API  `services/api/`
- Polls RPC `queryEvents` for the policy contract.
- Merges with off chain blocked logs from the agent.
- REST: `GET /accounts/:id`, `GET /agents/:id`, `GET /payments?agent=`, `GET /stats`.
- SSE stream for the live feed.
- Storage: SQLite.

### 8.5 Dashboard  `apps/web/`
**UI and visual design will be done separately by the owner using Refero MCP. Build only working, minimally styled screens with clean components and data hooks.** Keep logic out of view files so the UI can be reskinned easily.

Screens and features:
1. Connect / create smart account with passkey (Smart Account Kit)
2. Fund account with testnet USDC (show steps)
3. Add agent: generate agent key, set daily cap, per tx max, payees, expiry
4. Agent detail: spent today vs cap, remaining, payee list, expiry countdown
5. Live payment feed: time, payee, endpoint, amount, status, tx hash link to Stellar Lab or explorer
6. Blocked attempts list with reason
7. Revoke button per agent and global Pause
8. Export agent credentials as `.env` for the agent runner

Stack: Next.js + TypeScript + Tailwind (or Scaffold Stellar if it fits). Use generated typed clients for contracts.

## 9. Demo script (judges must be able to repeat this)

1. `pnpm demo:setup` deploys contracts to testnet, creates owner account, funds with test USDC, adds agent with cap 1 USDC/day, per tx 0.5, allowlist = paid-api payee.
2. `pnpm demo:start` starts paid-api, api and web.
3. `pnpm agent:demo` runs the scripted agent:
   - 3 small paid calls succeed (feed updates live)
   - `/premium/report` (2 USDC) is blocked: per tx cap
   - `/rogue/data` is blocked: payee not allowed
   - loop of small calls until the daily cap hits, then blocked: cap reached
4. Owner clicks Revoke. Next agent call fails: revoked.
5. Script prints contract IDs and tx hashes at the end.

## 10. Repo layout

```
/contracts/agent_policy        Rust Soroban contract + tests
/services/paid-api             x402 demo server
/services/api                  indexer + REST/SSE
/agent                         agent runner (LLM + scripted)
/apps/web                      dashboard
/scripts                       deploy, fund, setup, demo
/docs/SPIKE.md                 first check findings
/docs/ARCHITECTURE.md
README.md
AGENTS.md                      how to run, for AI agents and judges
.env.example                   no secrets
```

pnpm workspaces monorepo plus a Rust workspace for contracts.

## 11. README must include (submission rules)

- What it does and who it is for
- How to run: setup steps, env vars (no secrets), ONE command to start the demo
- Testnet contract IDs and a few tx hashes
- Which model is used (delegated smart account signer or vault fallback) and why
- What is finished and what is mocked. Be honest. Judges count anything they cannot verify as not done.
- Security notes: testnet only, kits not audited

## 12. Build order (one continuous run, no day plan)

Build straight through in this order. Do not stop between steps unless something is truly blocked. Commit after each step.

1. First check (section 6), pick the model, write SPIKE.md
2. Policy contract + full tests, deploy script
3. Paid API x402 server
4. Agent runner paying through the policy, all blocked cases working
5. Indexer + API + live feed
6. Dashboard flows (minimal style), passkey account, revoke
7. Demo scripts end to end on testnet
8. README, AGENTS.md, contract IDs, tx hashes

## 13. Judging map

- Working product (30): one command demo, scripted agent, real testnet tx
- Innovation (25): delegation + x402 + on chain policy together
- Market fit (25): clear user (teams running paid agents), clear pain (leaked keys, runaway spend)
- Code quality (20): typed clients, contract tests and fuzz, clean monorepo, clear docs

## 14. Stretch goals (only after core works)

- MPP streaming payments with the same caps
- Multiple agents per account, each with its own policy
- Telegram alert when an agent is blocked or hits 80% of cap
- Policy templates (Research bot, Trading bot, Support bot)
- OpenZeppelin Relayer so the agent needs no XLM for fees

## 15. Rules for Claude Code

- Testnet only. Never ask for or store real keys or seed phrases.
- Never commit secrets. Use `.env` and `.env.example`.
- Verify every API against current docs or Raven MCP. If this spec does not match the docs, follow the docs and note the change in `docs/SPIKE.md`.
- Work in small working steps. Commit after each milestone.
- Do not style the UI beyond basic layout. The owner will design it with Refero MCP.
- Only work done during the hackathon counts. Start from a fresh repo.
