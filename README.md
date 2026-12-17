# AgentAllowance

Give an AI agent its own spending key on Stellar, with limits that the blockchain enforces.

AI agents can now pay for APIs with x402. Today that usually means handing the agent a funded private key. If the agent loops, gets tricked by a prompt, or leaks the key, the whole balance is at risk.

With AgentAllowance the money stays in the owner's smart account. The agent gets a separate key that can only send USDC, only to approved sellers, up to a maximum per payment and per day, until a date the owner picks. The owner watches payments live and can revoke the key in one click. Every rule is checked by a contract, so it holds even if the agent's code is compromised.

It is for developers and teams that run paid agents, and for API sellers who want buyers with a budget they can trust.

> Testnet only. The smart account client kit is not audited, and neither is this project. Do not use it with real money.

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
- The demo account's owner key is in `.env`, so that the demo runs without a browser. Accounts made in the dashboard use a passkey.
- The LLM mode was tested only against a local stand-in for an LLM server, not with a real model.
- The public testnet RPC does not support `queryEvents` yet. The indexer tries it first and uses `getEvents`, so only the `getEvents` path has been used for real.
- Wallet sign-in was tested with the real Albedo, and with a stand-in for the Varial extension. xBull, LOBSTR, Hana and Rabet use the same code but have not been tried.
- The "try to overspend" game on the start page is a local simulation. It sends nothing to the network.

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
