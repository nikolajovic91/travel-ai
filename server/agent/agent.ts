import type Anthropic from "@anthropic-ai/sdk";
import type { ToolOutput } from "./mcp-tools.ts";
import type { AgentEvent, BookingPreview } from "../../shared/api.ts";
import { callModel, type ModelCall } from "./provider.ts";

export type { AgentEvent };

export interface AgentSetup {
  system: string;
  tools: Anthropic.Tool[];
  runTool: (name: string, input: unknown) => Promise<ToolOutput>;
  stopAfterTools?: boolean;
  /**
   * Tools that run only after the user confirms. The function checks the input
   * in code; the loop never calls runTool for these.
   */
  confirmTools?: Record<string, (input: unknown) => ConfirmCheck>;
}

export type ConfirmCheck =
  | { ok: true; preview: BookingPreview }
  | { ok: false; error: string };

/** A tool call waiting for the user, with the results of the other tools from the same response. */
export interface PendingAction {
  toolUseId: string;
  name: string;
  input: unknown;
  preview: BookingPreview;
  otherResults: Anthropic.ToolResultBlockParam[];
}

export type AgentResult =
  | { status: "done" }
  | { status: "awaiting_confirmation"; pending: PendingAction };

const MAX_STEPS = 5;


export async function runAgent(
  agent: AgentSetup,
  messages: Anthropic.MessageParam[],
  onEvent: (event: AgentEvent) => void,
): Promise<AgentResult> {
  let wroteText = false;

  for (let step = 1; step <= MAX_STEPS; step++) {
    let stepText = false;
    const onText = (delta: string) => {
      const separator = wroteText && !stepText ? "\n\n" : "";
      stepText = true;
      wroteText = true;
      onEvent({ type: "text", text: separator + delta });
    };

    const { response } = await retryIfEmpty(
      () => callModel(agent.system, messages, agent.tools, onText),
      (usage) => onEvent({ type: "usage", usage }),
    );
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "max_tokens") {
      throw new Error("The model stopped because the response was too long.");
    }
    if (response.stop_reason !== "tool_use") return { status: "done" };

    const { pending, rejected, toRun } = splitConfirmations(agent, response.content, onEvent);
    const results = inToolOrder(response.content, [
      ...rejected,
      ...(await runTools(agent, toRun, onEvent)),
    ]);
    if (pending) {
      // The history now ends with a tool call that has no result. The caller
      // saves it with the pending action and adds the result after the user decides.
      onEvent({ type: "confirm", toolUseId: pending.id, name: pending.name, preview: pending.preview });
      return {
        status: "awaiting_confirmation",
        pending: {
          toolUseId: pending.id,
          name: pending.name,
          input: pending.input,
          preview: pending.preview,
          otherResults: results,
        },
      };
    }

    messages.push({ role: "user", content: results });
    if (agent.stopAfterTools) {
      // The tool results were the answer, so close the turn with them, the
      // way the next request expects the history to end.
      const answer = results.map((result) => result.content).join("\n\n");
      messages.push({ role: "assistant", content: answer });
      return { status: "done" };
    }
  }

  throw new Error(`Agent did not finish within ${MAX_STEPS} steps.`);
}

/** The model gave up and wrote nothing twice. Shown to the user, never saved. */
export class EmptyAnswerError extends Error {
  constructor() {
    super("The model returned an empty answer.");
  }
}

/** No tool call and no text: never a valid answer, and the API rejects it in the history. */
export function isEmptyResponse(content: Anthropic.ContentBlockParam[]): boolean {
  return content.every((block) => block.type === "text" && !block.text.trim());
}

/**
 * Small local models sometimes answer with nothing, mostly right after a tool
 * result. The same call usually works the second time, so it is made once
 * more; if it is empty again, the turn fails instead of saving an empty answer.
 * Every call's usage is reported, the empty one too: it was paid for.
 */
export async function retryIfEmpty(
  call: () => Promise<ModelCall>,
  onUsage: (usage: ModelCall["usage"]) => void,
): Promise<ModelCall> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await call();
    onUsage(result.usage);
    if (!isEmptyResponse(result.response.content)) return result;
    console.warn(`Empty model answer (attempt ${attempt} of 2).`);
  }
  throw new EmptyAnswerError();
}

function isToolUse(block: Anthropic.ContentBlockParam): block is Anthropic.ToolUseBlockParam {
  return block.type === "tool_use";
}

function errorResult(toolUseId: string, text: string): Anthropic.ToolResultBlockParam {
  return { type: "tool_result", tool_use_id: toolUseId, content: text, is_error: true };
}

/**
 * Separates the tools that need the user's confirmation. An invalid input is
 * sent back to the model as an error right away: the user is never asked to
 * confirm something that could not be done. Only one call can wait at a time.
 */
export function splitConfirmations(
  agent: Pick<AgentSetup, "confirmTools">,
  content: Anthropic.ContentBlockParam[],
  onEvent: (event: AgentEvent) => void,
): {
  pending?: Anthropic.ToolUseBlockParam & { preview: BookingPreview };
  rejected: Anthropic.ToolResultBlockParam[];
  toRun: Anthropic.ToolUseBlockParam[];
} {
  const checks = agent.confirmTools ?? {};
  let pending: (Anthropic.ToolUseBlockParam & { preview: BookingPreview }) | undefined;
  const rejected: Anthropic.ToolResultBlockParam[] = [];
  const toRun: Anthropic.ToolUseBlockParam[] = [];

  for (const block of content.filter(isToolUse)) {
    const check = checks[block.name];
    if (!check) {
      toRun.push(block);
      continue;
    }
    const result = check(block.input);
    let error: string | undefined;
    if (!result.ok) error = result.error;
    else if (pending) error = "Only one request can wait for confirmation at a time. Offer this one again after the user decides on the first.";
    else pending = { ...block, preview: result.preview };

    if (error) {
      onEvent({ type: "tool_start", name: block.name, input: block.input });
      onEvent({ type: "tool_end", name: block.name, isError: true });
      rejected.push(errorResult(block.id, error));
    }
  }
  return { pending, rejected, toRun };
}

/** Puts tool results in the order the model asked for the tools. */
function inToolOrder(
  content: Anthropic.ContentBlockParam[],
  results: Anthropic.ToolResultBlockParam[],
): Anthropic.ToolResultBlockParam[] {
  const order = content.filter(isToolUse).map((block) => block.id);
  return [...results].sort((a, b) => order.indexOf(a.tool_use_id) - order.indexOf(b.tool_use_id));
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
  const toolUses = content.filter(isToolUse);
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
