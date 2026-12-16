import Anthropic from "@anthropic-ai/sdk";
import type { Tool as McpTool } from "@modelcontextprotocol/sdk/types.js";
import type { ModelResponse } from "./fake-model.ts";

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434";
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen3:8b";

// Ollama understands the same message format as the Claude API, so the
// Anthropic SDK works against it. The key is ignored, but the SDK needs one.
const ollama = new Anthropic({ baseURL: OLLAMA_URL, apiKey: "ollama" });

export function toModelTools(tools: McpTool[]): Anthropic.Tool[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
  }));
}
export async function ollamaModel(
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  onText: (delta: string) => void,
): Promise<{ response: ModelResponse; usage: Anthropic.Usage }> {
  const stream = ollama.messages.stream({
    model: OLLAMA_MODEL,
    max_tokens: 1024,
    thinking: { type: "disabled" },
    system,
    tools,
    messages,
  });
  stream.on("text", onText);
  const response = await stream.finalMessage();
  return {
    response: { stop_reason: response.stop_reason, content: response.content },
    usage: response.usage,
  };
}
