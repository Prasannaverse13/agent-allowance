# First check

Run on testnet (Protocol 30) on 2026-12-17 with throwaway keys. Reproduce with `pnpm spike`.

**Decision: smart account signer model. The vault fallback is not needed.**

## 1. Can x402 be paid from a smart account, signed by an agent key?

Yes, with two conditions that the docs do not mention.

The x402 client builds `USDC.transfer(from, to, amount)` and needs one signed auth entry for `from`. `from` can be a `C...` address: `@x402/stellar` 2.34 accepts an `authorizeEntry` override for contract accounts, and `smart-account-kit` 0.11 has `signAuthEntryWithSigners` for headless Ed25519 keys. Our adapter is `packages/core/src/x402.ts`.

| Attempt | Result |
| - | - |
| Agent key, rule without a policy, self-hosted facilitator | Paid: [`6ad84a87…`](https://stellar.expert/explorer/testnet/tx/6ad84a8711d828626e5427949c5f1b4165b43fea52395c9ace4889f798ba8b00) |
| Same payment, x402.org facilitator | Rejected: `fee_exceeds_maximum` |
| Same payment, OpenZeppelin Channels facilitator | Rejected: `fee_exceeds_maximum` |
| Agent key, OZ spending limit policy, self-hosted facilitator | Rejected: `event_not_transfer` |

### Condition 1: the facilitator must allow a higher fee

Both hosted facilitators cap the network fee at 50,000 stroops. A payment from an ordinary `G...` account simulated at 16,697 stroops and passed. The smart account payment simulated at about 1,152,000 stroops (0.115 XLM), because the account and verifier contracts run during authorization.

So the demo API settles with the official facilitator code (`@x402/stellar/exact/facilitator`) in its own process and a higher `maxTransactionFeeStroops`. The x402 spec allows operators to set this ceiling. It is a real facilitator that submits real transactions, but it is ours and not a third party.

### Condition 2: the policy must not emit events

Facilitators simulate the payment and reject it if any contract event other than one `transfer` appears. A policy runs inside that same transaction, so a `spend_ok` event breaks every payment. OpenZeppelin's own spending limit policy emits one and is therefore unusable with x402 today.

`AgentPolicy.enforce` is silent. The indexer reads the token's `transfer` events and finds the agent from the context rule ID inside the signed auth entry of each transaction.

### Delegated auth (Protocol 27)

The spec asked for CAP-71 delegated auth. The x402 specification says facilitators MUST NOT accept `sorobanCredentialsAddressWithDelegates`. We use an OpenZeppelin context rule with an external Ed25519 signer instead. It gives the same separation: the agent has its own key and never sees the owner's.

## 2. What do the existing policies cover?

| Rule | OZ spending limit policy | Custom `AgentPolicy` |
| - | - | - |
| Cap per period | Yes, rolling | Yes, rolling 24h |
| Max per payment | No | Yes |
| Payee allowlist | No | Yes |
| Expiry | Through the rule's `valid_until`, in ledgers | Yes, in seconds |
| Revoke and pause | Only by removing the rule | Yes |
| Works with x402 facilitators | No | Yes |

A custom policy is required.

## 3. Testnet USDC

- Issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` (Circle)
- Contract: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`

Checked three ways: the Stellar docs name this issuer, Horizon returns this contract ID for that code and issuer, and `@x402/stellar` uses the same contract as its testnet default.

The [Circle faucet](https://faucet.circle.com) needs a browser. Setup scripts instead buy USDC with friendbot XLM on the testnet DEX, which gives the same asset and can run unattended.

## Where we follow the docs and not the spec

| Spec | What we do | Why |
| - | - | - |
| `init(owner, token)` | No init. State is keyed by smart account and rule. | OZ policies are multi-tenant. There is no admin key to lose. |
| `add_agent(...)` | `install(...)` | This is the OZ `Policy` interface. It runs when the owner adds the rule. |
| `spend_ok` event | None | Condition 2 above. |
| `spent_in_window`, `window_start` | Hourly buckets | A single window lets an agent spend twice the cap around its reset. |
| RPC `queryEvents` | Tried first, then `getEvents` | It is in beta and the public testnet RPC answers `method not found`. |
| Shared fee relayer of Smart Account Kit | Our own route, `/api/relay` | It accepts browser requests only from the kit's own demo site. |
| Stellar Raven MCP | Not used | It needs an interactive OAuth login. APIs were checked against Stellar Skills, the official docs, and the source of each package. |
