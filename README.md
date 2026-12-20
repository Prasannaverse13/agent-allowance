# AgentAllowance

Give an AI agent its own spending key on Stellar, with limits that the blockchain enforces.

AI agents can now pay for APIs with x402. Today that usually means handing the agent a funded private key. If the agent loops, gets tricked by a prompt, or leaks the key, the whole balance is at risk.

With AgentAllowance the money stays in the owner's smart account. The agent gets a separate key that can only send USDC, only to approved sellers, up to a maximum per payment and per day, until a date the owner picks. The owner watches payments live and can revoke the key in one click. Every rule is checked by a contract, so it holds even if the agent's code is compromised.

It is for developers and teams that run paid agents, and for API sellers who want buyers with a budget they can trust.

> Testnet only. The smart account client kit is not audited, and neither is this project. Do not use it with real money.

**Live demo: https://agent-allowance-gray.vercel.app.** Choose "See the demo account", or connect a testnet wallet. The dashboard runs on Vercel. The indexer API and the paid x402 API run on Render's free plan ([render.yaml](render.yaml)), which sleeps when idle, so the first load can take about a minute. Paid API: https://agent-allowance-paid-api.onrender.com

## Contents

[Run the demo](#run-the-demo) · [On testnet](#on-testnet) · [How it works](#how-it-works) · [Architecture](#architecture) · [Integrations](#integrations) · [What is real and what is not](#what-is-real-and-what-is-not) · [Develop](#develop)

## Run the demo

You need Node 22.13 or newer and pnpm. You do not need keys, a wallet or an LLM.

```bash
pnpm install
pnpm demo
```

It takes about six minutes, because every payment is a real testnet transaction. It:

1. creates a smart account with 3 test USDC and an agent with a cap of 1 USDC per day and 0.5 per payment
2. starts the paid API, the indexer and the dashboard at http://localhost:3210 (choose "Open demo account" to watch)
3. submits an over-limit payment directly to the network, as a compromised agent would, and shows that the network refuses it
4. runs a scripted agent: small payments succeed, a 2 USDC report is blocked, an unapproved seller is blocked, and a runaway loop is stopped by the daily cap
5. revokes the agent and shows that its next payment is blocked

To go step by step instead, run `pnpm demo:setup`, `pnpm demo:start`, and then `pnpm agent:demo` in a second terminal. Click Revoke in the dashboard and run `pnpm agent:demo --once`.

### Use your own passkey or wallet

Run `pnpm demo:start`, open the dashboard and choose "Connect wallet". Create an account with a passkey, or sign in with Varial (formerly Freighter), Albedo, xBull, LOBSTR, Hana or Rabet. A wallet signs one transaction to create its smart account, and one for each change after that. Add test USDC, add an agent, and save the `agent.env` file it gives you in the project folder. Then run `pnpm agent:demo --env agent.env`.

### Use an LLM

Set `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` in `.env` for any OpenAI compatible endpoint, then:

```bash
pnpm agent:run "Plan my Chennai trip: get weather and news"
```

### Settings

`pnpm demo:setup` writes `.env` for you. [.env.example](.env.example) explains each value.

## On testnet

| | |
| - | - |
| AgentPolicy contract | [`CATTGNTSZRI37UCVDYTS63YJDSXJ7V7DYBKH22I7K52W7JY3EDSD2Z6K`](https://stellar.expert/explorer/testnet/contract/CATTGNTSZRI37UCVDYTS63YJDSXJ7V7DYBKH22I7K52W7JY3EDSD2Z6K) |
| Demo smart account | [`CCYUKDDB756ZGX4ZMDDGACOZ2WPMEKJGRJUH3ZCTKEFCEPZTKJ35NBTC`](https://stellar.expert/explorer/testnet/contract/CCYUKDDB756ZGX4ZMDDGACOZ2WPMEKJGRJUH3ZCTKEFCEPZTKJ35NBTC) |
| USDC (Circle) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

Transactions from one run of `pnpm demo`:

| What | Transaction |
| - | - |
| Agent added with its limits | [`1763ce78`](https://stellar.expert/explorer/testnet/tx/1763ce789a76b04cd7e456cdf016b888a01ed8c340bb7aceee3e13f264cb3923) |
| x402 payment, 0.01 USDC for weather | [`2bbee653`](https://stellar.expert/explorer/testnet/tx/2bbee653254f44cdfc043370325ca15e623b19e89cd8f4f01390e2e3c8c61339) |
| x402 payment, 0.05 USDC for news | [`000e4512`](https://stellar.expert/explorer/testnet/tx/000e45124ef5429d468be469fa02bfbe23e7734284916f9f8a440feb897d5f14) |
| 2 USDC attempt, refused by the network with error 4004 | [`08b446d6`](https://stellar.expert/explorer/testnet/tx/08b446d6debf72ab3fe425cc9aacd3ea3c113716c1981477c6a0efe8c5780529) |
| Agent revoked | [`3a23f31c`](https://stellar.expert/explorer/testnet/tx/3a23f31c7be4a03a94adbddba3b79fff4419c46d9dcd8d9d6a24182d8a8056dd) |

## How it works

This project uses the **smart account signer model**, not a vault. The owner's account is an OpenZeppelin smart account. The agent is an extra signer with its own rule, and our `AgentPolicy` contract is attached to that rule. Funds never move to the agent. This is simpler for the owner than a vault, and a leaked agent key can spend at most the daily cap, only at approved sellers, until the owner revokes it.

We tested this before building and found two things that anyone who combines x402 with smart accounts will run into:

- **A policy must not emit events during a payment.** x402 facilitators reject any payment with an event other than the token transfer. OpenZeppelin's own spending limit policy emits one, so it cannot be used with x402 today. Ours is silent, and the indexer identifies the agent from its signed authorization instead.
- **Hosted facilitators reject smart account payments.** They cap the network fee at 50,000 stroops. A smart account payment costs more on testnet today: one of ours was charged 1,825,007 stroops (0.18 XLM).

[docs/SPIKE.md](docs/SPIKE.md) has the evidence. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the design and what the agent key can and cannot do.

## Architecture

```mermaid
flowchart TB
    owner(["Owner: passkey or Stellar wallet"])
    agent(["AI agent: its own key"])

    subgraph local["Runs on your computer"]
        direction LR
        web["Dashboard"]
        api["Indexer and API"]
        runner["Agent runner"]
        seller["Paid API with x402 facilitator"]
    end

    subgraph chain["Stellar testnet"]
        direction LR
        usdc["USDC contract"]
        account["Owner's smart account<br/>OpenZeppelin v0.8.0"]
        policy["AgentPolicy<br/>our contract"]
    end

    owner -->|"add, change, pause, revoke"| web
    agent --- runner
    runner -->|"1. request, gets 402<br/>2. retries with signed payment"| seller
    runner -->|"signed report of each try"| api
    api -->|"live feed"| web
    web -->|"owner's signed transaction"| account
    seller -->|"3. submits the transfer"| usdc
    usdc -->|"4. asks the account to authorize"| account
    account -->|"5. checks the limits"| policy
    chain -.->|"events"| api
```

The owner's money never leaves the smart account. The agent's key is a second signer on that account, and it only works under a rule that sends every payment through `AgentPolicy`.

### One payment, step by step

```mermaid
sequenceDiagram
    autonumber
    participant A as Agent runner
    participant S as Paid API
    participant F as x402 facilitator
    participant U as USDC contract
    participant C as Smart account
    participant P as AgentPolicy

    A->>S: GET /weather
    S-->>A: 402 Payment Required (price, payTo, USDC)
    A->>A: Build USDC.transfer(account, payTo, amount)<br/>and sign it with the agent key under its own rule
    A->>S: GET /weather with the signed payment
    S->>F: verify, then settle
    F->>U: transfer
    U->>C: require_auth (runs __check_auth)
    C->>C: Check the agent's Ed25519 signature
    C->>P: enforce(payment, rule)
    alt Within every limit
        P-->>C: ok, spend recorded
        U-->>F: transfer done
        S-->>A: 200 with data and transaction hash
    else Over a limit, revoked, paused, expired or unknown seller
        P--xC: error, for example 4004 PerTxMaxExceeded
        Note over A,P: The whole transaction fails. No money moves.
    end
```

Normally the agent's own check catches a refusal before anything is sent: it simulates the signed payment first, and that simulation runs the same contracts. `pnpm demo:bypass` skips that check on purpose to show that the network itself refuses.

### What each part does

| Part | Folder | Job |
| - | - | - |
| AgentPolicy contract | `contracts/agent_policy` | Rust and Soroban. Holds each agent's limits and checks every payment. No admin: only the smart account can change its own entries. |
| Core library | `packages/core` | Shared TypeScript. Network settings, owner actions for every kind of owner, the x402 signer for smart accounts, and testnet funding helpers. |
| Typed contract client | `packages/agent-policy-client` | Generated from the contract with the Stellar SDK |
| Paid API | `services/paid-api` | Express server with four x402 endpoints, and the official x402 facilitator code running inside it |
| Agent runner | `agent` | Pays x402 paywalls from the smart account. Scripted demo, plus an LLM mode for any OpenAI compatible endpoint. |
| Indexer and API | `services/api` | Reads chain events into SQLite, accepts the agent's signed reports, and serves REST and a live SSE feed |
| Dashboard | `apps/web` | Next.js. Passkey and wallet sign-in, agents shown as cards, live activity, pause and revoke. |
| Scripts | `scripts` | Setup, deploy, the one-command demo, and the tests that run on testnet |

## Integrations

### Stellar and Soroban

| What | How we use it |
| - | - |
| Soroban Rust SDK 30.0.0 | `AgentPolicy` contract, built for Protocol 30 |
| Stellar CLI 30.0.1 | Building the contract and fetching the deployed OpenZeppelin code for tests |
| JavaScript SDK 17.4.0 | Every off-chain part. One pinned copy is shared by all packages. |
| Stellar RPC (`soroban-testnet.stellar.org`) | Simulating and sending transactions, reading contract state and events. The indexer tries the newer `queryEvents` first, then falls back to `getEvents`. |
| Horizon (`horizon-testnet.stellar.org`) | Classic payments and trustlines during setup |
| Friendbot | Free testnet XLM for new accounts |
| Testnet DEX | Setup swaps test XLM for USDC, so no browser faucet is needed |
| Circle USDC | The token agents spend. Issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, contract `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

### Smart accounts

| What | How we use it |
| - | - |
| OpenZeppelin smart account, stellar-accounts v0.8.0 | Every owner's account. WASM hash `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1`. The owner signs under rule 0. Each agent gets its own rule, limited to the USDC contract, with `AgentPolicy` attached. |
| Ed25519 verifier `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` | Checks agent signatures, and the demo owner's |
| WebAuthn verifier `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` | Checks passkey signatures |
| Smart Account Kit 0.11.1 | Passkey accounts in the browser, and signing the agent's payments |

All three OpenZeppelin parts are the shared testnet deployments published by Smart Account Kit. The contract tests run against the same account code, fetched from testnet.

### x402 payments

| What | How we use it |
| - | - |
| `@x402/express` 2.34.0 | Puts a price on each paid API route |
| `@x402/core` and `@x402/stellar` 2.34.0 | The agent's client, and the facilitator that verifies and settles payments |
| x402 `exact` scheme on `stellar:testnet` | The agent signs only an authorization entry. The facilitator builds the transaction and pays its fee. |

Hosted facilitators (x402.org and OpenZeppelin Channels) cap the network fee below what a smart account payment costs, so our paid API settles with the same official facilitator code itself. Set `FACILITATOR_URL` to use a hosted one.

### Sign-in

| What | How we use it |
| - | - |
| Passkeys (WebAuthn) | Fingerprint, face or PIN, through Smart Account Kit. Nothing to install. |
| Stellar Wallets Kit 2.8.0 | Varial (formerly Freighter), Albedo, xBull, LOBSTR, Hana and Rabet |

Most Stellar wallets can sign transactions but not Soroban authorization entries. So the wallet's address is a signer of its smart account and also the source of each transaction, and one ordinary signature covers both. The wallet deploys its account with a fixed salt, so the same wallet always opens the same account. MetaMask is not offered: its Stellar adapter works on mainnet only.

### Contract interface

`AgentPolicy` implements the OpenZeppelin `Policy` interface, which the smart account calls:

| Function | Called by | Effect |
| - | - | - |
| `install` | The account, when the owner adds an agent's rule | Stores the agent's limits |
| `enforce` | The account, on every payment the agent signs | Checks the limits and records the spend, or refuses |
| `uninstall` | The account, when the rule is removed | Deletes the agent |

The owner calls these through the account's `execute`:

| Function | Effect |
| - | - |
| `update_agent` | Replaces the limits. Spend so far still counts. |
| `revoke_agent` | Stops the agent for good, from the next payment |
| `pause` and `unpause` | Stops or restarts every agent of the account |
| `get_agent`, `is_paused`, `check` | Read-only. `check` explains which limit a payment would break. |

Error codes and design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#agentpolicy).

### Local services

| Service | Port | Endpoints |
| - | - | - |
| Dashboard | 3210 | The web app, plus three local routes: fee relay for passkey accounts, a free 2 USDC button, and signing for the demo account |
| Paid API | 4021 | `GET /` price list. Paid: `/weather` 0.01, `/news/summary` 0.05, `/premium/report` 2, and `/rogue/data` 0.01 to a seller that is never approved. |
| Indexer and API | 4022 | `GET /accounts/:id`, `/agents/:id`, `/payments`, `/stats`, `/stream` (live feed), `POST /attempts` (signed agent reports) |

## What is real and what is not

**Works, and is tested on testnet**

- The AgentPolicy contract: daily cap over any 24 hours, maximum per payment, allowlist, expiry, revoke, pause, changing limits
- x402 payments from a smart account, signed by the agent's key
- Accounts owned by a passkey or by a Stellar wallet. The same wallet always opens the same account, and another wallet cannot control it.
- Live feed, blocked attempts, revoke, pause and credential export in the dashboard
- 33 contract tests, including property tests on the cap and tests inside the real OpenZeppelin account code. 10 API tests. A testnet test of wallet ownership. A browser test of the dashboard with a virtual passkey and a stubbed wallet extension.

**Mocked or limited**

- The paid API returns canned weather and news. Only the payments are real.
- The x402 facilitator is the official code, but it runs inside our paid API with a higher fee limit. It is not an independent third party. Set `FACILITATOR_URL` to use another one.
- Blocked attempts are refused before they reach the ledger, so the list comes from the agent's signed reports. A compromised agent could hide them. It cannot hide payments. `pnpm demo:bypass` gives on-chain proof of a refusal.
- Network fees for passkey accounts, and the "Get 2 test USDC" button, use a local test account.
- The demo account's owner key is in `.env`, so that the demo runs without a browser. Accounts made in the dashboard use a passkey or a wallet.
- The LLM mode was tested only against a local stand-in for an LLM server, not with a real model.
- The public testnet RPC does not support `queryEvents` yet. The indexer tries it first and uses `getEvents`, so only the `getEvents` path has been used for real.
- Wallet sign-in was tested with the real Albedo, and with a stand-in for the Varial extension. xBull, LOBSTR, Hana and Rabet use the same code but have not been tried.
- The "try to overspend" game on the start page is a local simulation. It sends nothing to the network.
- On the hosted demo, the indexer's database resets when the free server restarts. It rebuilds payments from the last 7 days of chain history, but blocked attempts reported before the restart are lost.

## Develop

```bash
pnpm test        # contract and API tests (needs Rust)
pnpm typecheck
pnpm test:wallet # wallet ownership on testnet
pnpm test:e2e    # browser test, with pnpm demo:start running
```

To change the contract you need Rust with the `wasm32v1-none` target and Stellar CLI 30.0.1. [AGENTS.md](AGENTS.md) lists every command. [docs/PROGRESS.md](docs/PROGRESS.md) shows what is done and what is left.

## License

MIT
