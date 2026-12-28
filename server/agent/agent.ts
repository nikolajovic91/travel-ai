import type Anthropic from "@anthropic-ai/sdk";
import type { ToolOutput } from "./mcp-tools.ts";
import { callModel, type ModelUsage } from "./provider.ts";

export interface AgentSetup {
  system: string;
  tools: Anthropic.Tool[];
  runTool: (name: string, input: unknown) => Promise<ToolOutput>;
  stopAfterTools?: boolean;
}

const MAX_STEPS = 5;

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; name: string; input: unknown }
  | { type: "tool_end"; name: string; isError: boolean }
  /** Tokens and cost of one model call; a turn can have several. */
  | { type: "usage"; usage: ModelUsage };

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

    const { response, usage } = await callModel(
      agent.system,
      messages,
      agent.tools,
      onText,
    );
    onEvent({ type: "usage", usage });
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "max_tokens") {
      throw new Error("The model stopped because the response was too long.");
    }
    if (response.stop_reason !== "tool_use") return;

    const results = await runTools(agent, response.content, onEvent);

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

/**
 * Runs every tool the model asked for in one response, in parallel. They
 * can't depend on each other: the model asked for all of them before seeing
 * any result. Promise.all keeps the order, so each result stays next to its
 * tool_use id. runTool returns errors as output instead of throwing.
 */
export async function runTools(
  agent: Pick<AgentSetup, "runTool">,
  content: Anthropic.ContentBlockParam[],
  onEvent: (event: AgentEvent) => void,
): Promise<Anthropic.ToolResultBlockParam[]> {
  const toolUses = content.filter(
    (block): block is Anthropic.ToolUseBlockParam => block.type === "tool_use",
  );
  return Promise.all(
    toolUses.map(async (block) => {
      onEvent({ type: "tool_start", name: block.name, input: block.input });
      const output = await agent.runTool(block.name, block.input);
      onEvent({ type: "tool_end", name: block.name, isError: output.isError });
      return {
        type: "tool_result" as const,
        tool_use_id: block.id,
        content: output.text,
        is_error: output.isError,
      };
    }),
  );
}
