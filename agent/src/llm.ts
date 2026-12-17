/** Minimal tool-calling loop for any OpenAI compatible chat completions endpoint. */
export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}

interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
interface Message {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const MAX_STEPS = 12;

async function complete(config: LlmConfig, messages: Message[], tools: Tool[]): Promise<Message> {
  const res = await fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      messages,
      tools: tools.map(({ name, description, parameters }) => ({
        type: "function", function: { name, description, parameters },
      })),
    }),
  });
  if (!res.ok) throw new Error(`LLM answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { choices?: { message: Message }[] };
  const message = body.choices?.[0]?.message;
  if (!message) throw new Error("LLM answer has no message");
  return message;
}

async function runTool(call: ToolCall, tools: Tool[]): Promise<unknown> {
  const tool = tools.find((t) => t.name === call.function.name);
  if (!tool) return { error: `Unknown tool ${call.function.name}` };
  try {
    return await tool.run(JSON.parse(call.function.arguments || "{}"));
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export async function runGoal(config: LlmConfig, system: string, goal: string, tools: Tool[]): Promise<string> {
  const messages: Message[] = [
    { role: "system", content: system },
    { role: "user", content: goal },
  ];
  for (let step = 0; step < MAX_STEPS; step++) {
    const answer = await complete(config, messages, tools);
    messages.push(answer);
    if (!answer.tool_calls?.length) return answer.content ?? "";
    // One at a time: payments from one account should settle in order.
    for (const call of answer.tool_calls) {
      const output = await runTool(call, tools);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
    }
  }
  return `Stopped after ${MAX_STEPS} steps without a final answer.`;
}
