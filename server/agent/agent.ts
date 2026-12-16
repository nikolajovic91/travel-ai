import type Anthropic from "@anthropic-ai/sdk";
import { fakeModel, type ModelResponse } from "./fake-model.ts";
import type { ToolOutput } from "./mcp-tools.ts";
import { ollamaModel } from "./ollama-model.ts";

export interface AgentSetup {
  system: string;
  tools: Anthropic.Tool[];
  runTool: (name: string, input: unknown) => Promise<ToolOutput>;
  stopAfterTools?: boolean;
}

const MAX_STEPS = 5;
const USE_FAKE_MODEL = process.env.AGENT_MODEL === "fake";

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; name: string; input: unknown }
  | { type: "tool_end"; name: string; isError: boolean };

export async function runAgent(
  agent: AgentSetup,
  messages: Anthropic.MessageParam[],
  onEvent: (event: AgentEvent) => void,
): Promise<void> {
  let wroteText = false;

  for (let step = 1; step <= MAX_STEPS; step++) {
    let stepText = false;
    const onText = (delta: string) => {
      const separator = wroteText && !stepText ? "\n\n" : "";
      stepText = true;
      wroteText = true;
      onEvent({ type: "text", text: separator + delta });
    };

    let response: ModelResponse;
    if (USE_FAKE_MODEL) {
      response = fakeModel(messages);
      for (const block of response.content) {
        if (block.type === "text") onText(block.text);
      }
    } else {
      response = await ollamaModel(agent.system, messages, agent.tools, onText);
    }
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "max_tokens") {
      throw new Error("The model stopped because the response was too long.");
    }
    if (response.stop_reason !== "tool_use") return;

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;

      onEvent({ type: "tool_start", name: block.name, input: block.input });
      const output = await agent.runTool(block.name, block.input);
      onEvent({ type: "tool_end", name: block.name, isError: output.isError });

      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: output.text,
        is_error: output.isError,
      });
    }

    messages.push({ role: "user", content: results });
    if (agent.stopAfterTools) {
      // The tool results were the answer, so close the turn with them, the
      // way the next request expects the history to end.
      const answer = results.map((result) => result.content).join("\n\n");
      messages.push({ role: "assistant", content: answer });
      return;
    }
  }

  throw new Error(`Agent did not finish within ${MAX_STEPS} steps.`);
}
