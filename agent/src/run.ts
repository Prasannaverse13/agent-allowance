/** LLM agent: pnpm agent:run "Plan my Chennai trip: get weather and news" */
import { paidApi, walletFromEnv } from "./config";
import { runGoal, type Tool } from "./llm";
import { logCall } from "./log";

const goal = process.argv.slice(2).filter((arg) => arg !== "--").join(" ").trim();
const { LLM_BASE_URL, LLM_API_KEY, LLM_MODEL } = process.env;
if (!goal || !LLM_BASE_URL || !LLM_API_KEY || !LLM_MODEL) {
  console.error('Usage: pnpm agent:run "goal"\nNeeds LLM_BASE_URL, LLM_API_KEY and LLM_MODEL in .env. For a run without an LLM use pnpm agent:demo.');
  process.exit(1);
}

const wallet = walletFromEnv();
const catalog = (await (await fetch(paidApi)).json()) as {
  routes: { path: string; priceUsdc: string; description: string }[];
};

const tools: Tool[] = catalog.routes.map((route) => ({
  name: route.path.slice(1).replaceAll(/\W+/g, "_"),
  description: `${route.description}. Costs ${route.priceUsdc} USDC per call.`,
  parameters: {
    type: "object",
    properties: {
      query: { type: "object", description: "Query string parameters", additionalProperties: { type: "string" } },
    },
  },
  run: async ({ query }) => {
    const search = new URLSearchParams(query as Record<string, string> | undefined).toString();
    const path = `${route.path}${search ? `?${search}` : ""}`;
    const result = await wallet.get(paidApi + path);
    logCall(path, result);
    return result.status === "paid" || result.status === "free"
      ? result.body
      : { error: `Payment ${result.status}: ${result.reason}` };
  },
}));

const system = [
  "You complete the user's goal with paid APIs. Each call spends the owner's money, so make only the calls you need.",
  "Spending limits are enforced on chain. If a payment is blocked, do not retry it: continue without it and tell the user what was blocked and why.",
].join("\n");

console.log(`Goal: "${goal}"\n`);
console.log(`\n${await runGoal({ baseUrl: LLM_BASE_URL, apiKey: LLM_API_KEY, model: LLM_MODEL }, system, goal, tools)}`);
