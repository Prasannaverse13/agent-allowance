# For AI agents and judges

Everything runs on Stellar testnet. No keys, accounts or API keys are needed in advance.

## Run it

```bash
pnpm install
pnpm demo --exit   # 5 to 7 minutes, exits 0 only if every step behaved as expected
```

Needs Node 22.13 or newer and pnpm. Rust and Stellar CLI 30.0.1 are needed only to change the contract. Ports 3210, 4021 and 4022 must be free.

`pnpm demo` without `--exit` leaves the dashboard at http://localhost:3210. Choose "Open demo account".

## Commands

| Command | What it does |
| - | - |
| `pnpm demo` | Setup, servers, scripted agent, revoke, summary |
| `pnpm demo:setup` | New smart account and agent. Run it again for a fresh daily cap. |
| `pnpm demo:start` | Paid API, indexer and dashboard. Add `--light` to serve the built dashboard with less memory. |
| `pnpm agent:demo` | Scripted agent. Needs `demo:start` and an unused agent. |
| `pnpm agent:run "goal"` | LLM agent. Needs `LLM_*` in `.env`. |
| `pnpm demo:bypass` | Submits an over-limit payment directly to the network. Run it before `agent:demo`. |
| `pnpm demo:owner revoke` | Also `pause` and `unpause` |
| `pnpm test` | Contract and API tests |
| `pnpm test:wallet` | A wallet creates, uses and controls its smart account on testnet |
| `pnpm test:e2e` | Dashboard in a real browser with a virtual passkey and a stubbed wallet extension. Needs `demo:start` and Chrome or Edge. |
| `pnpm typecheck` | All packages |

## Where things are

| Path | Content |
| - | - |
| `contracts/agent_policy` | The policy contract. Start with `src/lib.rs`. |
| `packages/core` | Network constants, owner actions, x402 signer for smart accounts |
| `packages/agent-policy-client` | Generated. Change the contract, then run `contract:build` and `contract:bindings`. |
| `agent` | Agent wallet, scripted demo, LLM loop |
| `services/paid-api` | x402 server with its own facilitator |
| `services/api` | Indexer, REST, SSE |
| `apps/web` | Dashboard |
| `deployments/testnet.json` | Deployed contract |

## Rules for changes

- Testnet only. Never commit `.env` or any secret.
- Do not emit an event from `AgentPolicy.enforce`. x402 facilitators would reject every payment. A test guards this.
- Keep one version of `@stellar/stellar-sdk`. It is pinned in `pnpm-workspace.yaml`.
- After changing the contract: `pnpm contract:test`, `pnpm contract:build`, `pnpm contract:bindings`, `pnpm contract:deploy`.
- Keep logic out of `apps/web/src/components`.
