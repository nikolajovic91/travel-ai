import Anthropic from "@anthropic-ai/sdk";
import { fakeModel, type ModelResponse } from "./fake-model.ts";
import { OLLAMA_MODEL, ollamaModel } from "./ollama-model.ts";

const PROVIDERS = ["ollama", "claude", "fake"] as const;
type Provider = (typeof PROVIDERS)[number];

function readProvider(): Provider {
  const value = process.env.AGENT_PROVIDER ?? "ollama";
  if (!PROVIDERS.includes(value as Provider)) {
    throw new Error(`AGENT_PROVIDER must be one of ${PROVIDERS.join(", ")}, got "${value}".`);
  }
  return value as Provider;
}

const PROVIDER = readProvider();
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5";

// USD per million tokens, from Anthropic's price list on 2026-12-16. Haiku 5.5
// costs more above 100K input tokens; our prompts stay far below that.
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

if (PROVIDER === "claude" && !PRICES[CLAUDE_MODEL]) {
  throw new Error(
    `No price for ${CLAUDE_MODEL}. Add it to PRICES in provider.ts so its cost is logged.`,
  );
}

export interface ModelUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface ModelCall {
  response: ModelResponse;
  usage: ModelUsage;
}

/** Tokens and cost of one call. Models without a price (local ones) cost 0. */
export function usageOf(
  model: string,
  usage: { input_tokens: number; output_tokens: number },
): ModelUsage {
  const price = PRICES[model] ?? { input: 0, output: 0 };
  return {
    model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    costUsd:
      (usage.input_tokens * price.input + usage.output_tokens * price.output) / 1e6,
  };
}

export function providerName(): string {
  if (PROVIDER === "claude") return `Claude API, model ${CLAUDE_MODEL}`;
  if (PROVIDER === "fake") return "fake model (AGENT_PROVIDER=fake)";
  return `Ollama, model ${OLLAMA_MODEL}`;
}

let claude: Anthropic | undefined;

async function claudeModel(
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  onText: (delta: string) => void,
): Promise<ModelCall> {
  claude ??= new Anthropic();
  const stream = claude.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    // Same effort for every model, so a comparison measures the model only.
    output_config: { effort: "medium" },
    system,
    tools,
    messages,
  });
  stream.on("text", onText);
  const response = await stream.finalMessage();
  if (response.stop_reason === "refusal") {
    throw new Error("Claude declined to answer this request.");
  }
  return {
    response: { stop_reason: response.stop_reason, content: response.content },
    usage: usageOf(CLAUDE_MODEL, response.usage),
  };
}

/**
 * One model call and what it used. Which model runs is chosen once, by
 * AGENT_PROVIDER.
 */
export async function callModel(
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  onText: (delta: string) => void,
): Promise<ModelCall> {
  if (PROVIDER === "claude") return claudeModel(system, messages, tools, onText);

  if (PROVIDER === "fake") {
    const response = fakeModel(messages, tools);
    for (const block of response.content) {
      if (block.type === "text") onText(block.text);
    }
    return { response, usage: usageOf("fake", { input_tokens: 0, output_tokens: 0 }) };
  }

  const { response, usage } = await ollamaModel(system, messages, tools, onText);
  return { response, usage: usageOf(OLLAMA_MODEL, usage) };
}
