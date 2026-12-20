/**
 * The launch video's scenes, in order, with the narrator's line for each.
 *
 * `scripts/voice.mts` turns each line into speech and records how long it runs. A scene lasts as
 * long as its line plus a short pause, and never less than `minSeconds`.
 */
export const SCENES = [
  { id: "hook", minSeconds: 6, line: "Your AI agent just found an API it needs. It costs one cent. Who pays?" },
  { id: "problem", minSeconds: 8, line: "Today, you hand it a funded private key. If it loops, gets prompt-injected, or leaks that key, your whole balance is gone." },
  { id: "reveal", minSeconds: 6, line: "Meet AgentAllowance. Give your agent an allowance, not your wallet." },
  { id: "policy", minSeconds: 10, line: "You set the rules in one sentence. One USDC a day, fifty cents at a time, only at sellers you trust, until Friday. A contract on Stellar enforces every word." },
  { id: "signin", minSeconds: 7, line: "Sign in with a passkey, or any Stellar wallet. No seed phrase to copy." },
  { id: "create", minSeconds: 7, line: "Create an agent, and it gets its own key, on its own card. Your keys never leave you." },
  { id: "pay", minSeconds: 8, line: "Your agent pays for APIs with x402, in USDC, straight from your smart account. Every payment prints live." },
  { id: "blocked", minSeconds: 9, line: "Asks for too much? Blocked. Unknown seller? Blocked. Stuck in a loop? The daily cap stops it." },
  { id: "bypass", minSeconds: 7, line: "Even if the agent skips our code and goes straight to the network, Stellar itself says no." },
  { id: "revoke", minSeconds: 6, line: "Changed your mind? Cut up the card. One click, and it's done." },
  { id: "stack", minSeconds: 7, line: "Built on Soroban, OpenZeppelin smart accounts, x402, and passkeys. Live on Stellar testnet." },
  { id: "end", minSeconds: 6, line: "AgentAllowance. Spending power, with limits." },
] as const;

export type SceneId = (typeof SCENES)[number]["id"];

export const FPS = 30;
/** Pause after each line, so a scene can land before the next begins. */
export const TAIL_SECONDS = 0.7;
