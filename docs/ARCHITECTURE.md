# Architecture

```
 Owner's browser                                        Stellar testnet
┌──────────────────┐  passkey signature   ┌─────────────────────────────────────┐
│ Dashboard        │─────────────────────►│ Smart account (OpenZeppelin v0.8.0) │
│ apps/web         │                      │  rule 0: owner, any call            │
└───▲──────────────┘                      │  rule 1: agent key, USDC only ──┐   │
    │ REST + SSE                          └──────────▲──────────────────────┼───┘
┌───┴──────────────┐  getEvents                      │ __check_auth         │ enforce
│ Indexer and API  │◄──────────────┐                 │                      ▼
│ services/api     │               │      ┌──────────┴─────────┐  ┌────────────────┐
└───▲──────────────┘               └──────│ USDC contract      │  │ AgentPolicy    │
    │ signed attempt reports              │ transfer(from, to) │  │ caps, payees,  │
┌───┴──────────────┐                      └──────────▲─────────┘  │ expiry, revoke │
│ Agent            │  HTTP 402, pay, retry           │            └────────────────┘
│ agent/           │─────────────────►┌──────────────┴─────┐
└──────────────────┘                  │ Paid API           │
                                      │ services/paid-api  │
                                      │ + x402 facilitator │
                                      └────────────────────┘
```

## One payment

1. The agent calls `GET /weather` and gets `402` with a price and a `payTo` address.
2. The x402 client builds `USDC.transfer(smart account, payTo, amount)`. The agent signs the authorization entry with its own key, under its own rule ID.
3. The client simulates the signed transaction. USDC asks the smart account for authorization. The account checks the agent's signature and calls `AgentPolicy.enforce`. If a limit is broken, everything stops here.
4. The agent repeats the request with the signed payment. The facilitator verifies it, pays the network fee and submits it. `enforce` runs again in the real transaction, and this run is the one that counts.
5. The API answers with the data and the transaction hash.

The agent's code is not trusted at any step. `pnpm demo:bypass` skips step 3 and the facilitator, and submits an over-limit payment directly. The network refuses it.

## What the agent key can do

| Attempt | Stopped by |
| - | - |
| Pay too much, too often, or to the wrong address | `AgentPolicy` |
| Call `approve` so that someone else can pull funds | `AgentPolicy`: only `transfer` is accepted |
| Use another token or contract | The account: the rule matches only the USDC contract |
| Change its own limits, or use the owner's rule | The account: the key is not a signer of that rule |
| Pay with no signature | `AgentPolicy`: it checks that the agent signed |

`contracts/agent_policy/tests/smart_account.rs` covers these against the real account code.

## AgentPolicy

- **State** is keyed by smart account and rule ID. There is no admin and no owner of the contract. Only the smart account can change its own entries.
- **Daily cap** holds for any 24 hours, not per calendar day. Spend is kept in hourly buckets, at most 25 of them. An hour stops counting only when all of it is more than 24 hours old, so budget can return up to one hour late but never early.
- **Revoke** is final. To bring an agent back, add it again with a new key.
- **Pause** stops every agent of one smart account. The owner can still spend.
- **`enforce` emits no event**, because x402 facilitators reject payments that do. See [SPIKE.md](SPIKE.md).
- **`check`** runs the same evaluation without a signature. The agent uses it to explain a refusal, since the network reports only a generic authorization error.

| Code | Name | | Code | Name |
| - | - | - | - | - |
| 4000 | AgentRevoked | | 4005 | DailyCapExceeded |
| 4001 | AccountPaused | | 4006 | InvalidAmount |
| 4002 | AgentExpired | | 4007 | OnlyTransferAllowed |
| 4003 | PayeeNotAllowed | | 4008 | AgentSignatureMissing |
| 4004 | PerTxMaxExceeded | | 4020 to 4026 | Setup errors |

## Indexer

The chain is the source of truth for payments. The indexer reads `agent_*` and `paused` events from AgentPolicy and `transfer` events from USDC. It links a transfer to an agent by reading the rule ID from the signed authorization entry inside the transaction. That value is covered by the agent's signature, so it cannot be faked.

A blocked payment leaves nothing on chain. The agent reports it to the API, signed with its key, and the API checks the signature against the key registered on chain. A compromised agent can hide its blocked attempts. It cannot hide payments.

Limits and spend shown in the dashboard are read from the contract on each request, not from the database.

## Dashboard

Logic sits in `src/lib` and `src/hooks`. Design tokens and the meaning of each colour are in `src/app/globals.css`, and shared elements in `src/components/ui.tsx`. Agents are drawn as payment cards and activity as a till receipt. Animations follow the system setting for reduced motion.

`src/lib/owner.ts` defines one `Owner` interface with three implementations: `PasskeyOwner` signs in the browser with Smart Account Kit, `WalletOwner` asks a Stellar wallet through Stellar Wallets Kit, and `DemoOwner` asks the local server to sign with the key that `pnpm demo:setup` made.

### Wallet owners

Most Stellar wallets can sign transactions but not Soroban authorization entries. So the wallet's address is a delegated signer of its smart account and also the source of every transaction. One transaction signature then proves both, and any wallet works. The wallet deploys the account itself with a fixed salt, so the same wallet address always leads to the same account and nothing has to be stored. The code is in `packages/core/src/walletOwner.ts`.

Three local server routes use demo keys from `.env` and accept only same-origin requests:

| Route | Purpose |
| - | - |
| `/api/relay` | Pays network fees for passkey accounts. Refuses any entry that would act as the fee account. |
| `/api/fund` | Sends 2 test USDC to an account |
| `/api/demo-owner` | Signs owner actions for the demo account |
