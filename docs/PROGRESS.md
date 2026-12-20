# Progress

Last updated: 20 December 2026

Repository: https://github.com/Prasannaverse13/agent-allowance

**The project works end to end on Stellar testnet.** All eight build steps in `PROJECT_SPEC.md` are done. The visual design and wallet sign-in were added after that. What is left is mostly the submission itself.

Deadline: 29 December 2026, 20:00 UTC. In India that is 30 December, 1:30 AM.

Rules as found in public summaries: a public repository with a README and run instructions, a deployment on testnet or mainnet that judges can verify through contract IDs or transaction hashes, and only work done from 14 December. Judging: working product 30, innovation 25, market fit 25, code quality 20. Winners pass an ID check and send a W-8BEN tax form within 14 days.

## Done

| Step | Result |
| - | - |
| 1. First check | An agent key can pay x402 from a smart account. No vault needed. See [SPIKE.md](SPIKE.md). |
| 2. Policy contract | `AgentPolicy` is deployed on testnet. It checks the daily cap, maximum per payment, allowed sellers, expiry, revoke and pause. |
| 3. Paid API | Four x402 endpoints priced in test USDC |
| 4. Agent | A scripted demo and an LLM mode |
| 5. Indexer and API | Payments, blocked attempts and a live feed |
| 6. Dashboard | Passkey accounts, add agent, change limits, pause, revoke, export credentials |
| 7. Demo | `pnpm demo` runs everything in about six minutes. It passed from a fresh clone on 17 December, before the new design was added. |
| 8. Docs | README, AGENTS.md and architecture notes |
| Design | Agents look like payment cards and activity prints like a receipt. Researched with Refero. |
| Wallets | Sign in with Varial (formerly Freighter), Albedo, xBull, LOBSTR, Hana or Rabet |

AgentPolicy contract: `CATTGNTSZRI37UCVDYTS63YJDSXJ7V7DYBKH22I7K52W7JY3EDSD2Z6K`

Example transactions are in the [README](../README.md#on-testnet).

## Tested

| What | Result |
| - | - |
| Contract tests | 33 pass |
| API tests | 10 pass |
| Wallet ownership on testnet | 5 checks pass |
| Dashboard in a real browser | 15 checks pass |
| Real Albedo wallet | Create account, add agent and revoke work |

## Problems found and solved

- **Policies that emit events break x402.** Facilitators reject the payment. Our contract emits none while paying.
- **Hosted facilitators reject smart account payments,** because the network fee is above their limit. The paid API runs the official facilitator code itself.
- **Most Stellar wallets cannot sign Soroban authorization entries.** Our sign-in needs only a normal transaction signature.
- **Albedo hung while creating an account.** The browser had blocked its window. The app now asks for a click first, and says so if a window is blocked or closed.

## Not done or not tested

- The LLM mode has not been run with a real model. It needs an API key.
- xBull, LOBSTR, Hana and Rabet have not been tried. Varial was tested with a stand-in for its extension.
- MetaMask is left out. Its Stellar adapter (0.3.0) works on mainnet only.
- Weather and news content is canned. Only the payments are real.
- None of the stretch goals in the spec are started, apart from several agents on one account, which works.

## Before submitting

- [ ] Open the official rules page in a browser and compare: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules
- [x] Git email checked. Commits use a private GitHub noreply address.
- [x] Pushed to a public GitHub repository
- [x] Hosted: dashboard https://agent-allowance-gray.vercel.app (Vercel, builds from main), API and paid API on Render free plan from render.yaml
- [ ] Run `pnpm demo --exit` once more from a fresh clone
- [x] Launch video made (1:27, `video/out/agent-allowance-launch.mp4`, not in git). Upload it before submitting.
- [ ] Submit on DoraHacks with "Submit BUIDL": repository link, contract ID, video
- [ ] Optional: try the LLM mode with a real model

Testnet can be reset. If the contract is gone, run `pnpm contract:build`, then `pnpm contract:deploy`, and update the contract ID in the README and here.

## Carry on from here

```bash
cd D:\stellar
pnpm demo:setup            # a new demo account with a full daily cap
pnpm demo:start --light    # dashboard at http://localhost:3210
pnpm agent:demo            # in a second terminal
```

`--light` uses the built dashboard and needs less memory. After changing the dashboard's code, or on a fresh clone, first run `pnpm --filter @agent-allowance/web build`.

Keys for the demo are in `.env`, which is not in Git. Copy that file too if you move to another computer.
