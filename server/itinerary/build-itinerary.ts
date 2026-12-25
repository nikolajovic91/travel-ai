import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { callModel, type ModelCall, type ModelUsage } from "../agent/provider.ts";
import { loadPrompt } from "../prompts/load-prompt.ts";
import {
  contentProblems,
  ModelItinerary,
  withTotals,
  type Itinerary,
  type ItineraryRequest,
} from "./schema.ts";

/**
 * The structure comes from a tool: the model "calls" save_itinerary, and its
 * arguments are the itinerary. We never run the tool; we only read its input.
 */
// The "$schema" line is for JSON Schema tools, not for a tool definition.
const itinerarySchema: Record<string, unknown> = { ...z.toJSONSchema(ModelItinerary) };
delete itinerarySchema.$schema;
export const SAVE_ITINERARY: Anthropic.Tool = {
  name: "save_itinerary",
  description: "Saves the finished day-by-day itinerary. Call it once with the whole plan.",
  input_schema: itinerarySchema as Anthropic.Tool.InputSchema,
};

/** First try plus one retry with the error. Then we give up. */
const MAX_ATTEMPTS = 2;

export interface ItineraryResult {
  itinerary: Itinerary;
  attempts: number;
  usage: ModelUsage[];
}

type CallModel = (
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  onText: (delta: string) => void,
) => Promise<ModelCall>;

function userMessage(request: ItineraryRequest): string {
  const lines = [`Plan ${request.days} days in ${request.city}.`];
  // The user's own words go inside tags, so the model treats them as data.
  if (request.interests) lines.push(`<interests>${request.interests}</interests>`);
  return lines.join("\n");
}

/** The plan if the answer is valid, or what was wrong with it, written for the model. */
function checkAnswer(
  block: Anthropic.ToolUseBlockParam | undefined,
  request: ItineraryRequest,
): { plan: ModelItinerary } | { problem: string } {
  if (!block) {
    return { problem: "You did not call save_itinerary. Call it with the whole plan; don't write it as text." };
  }
  const parsed = ModelItinerary.safeParse(block.input);
  if (!parsed.success) {
    return { problem: `The itinerary does not match the schema:\n${z.prettifyError(parsed.error)}` };
  }
  const problems = contentProblems(parsed.data, request);
  if (problems.length > 0) return { problem: problems.join("\n") };
  return { plan: parsed.data };
}

export async function buildItinerary(
  request: ItineraryRequest,
  call: CallModel = callModel,
): Promise<ItineraryResult> {
  const system = loadPrompt("itinerary");
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: userMessage(request) }];
  const usage: ModelUsage[] = [];
  let lastProblem = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const { response, usage: callUsage } = await call(system, messages, [SAVE_ITINERARY], () => {});
    usage.push(callUsage);
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "max_tokens") {
      // A cut-off plan is not worth a retry: the next one would be as long.
      throw new Error("The itinerary was too long for the model's answer limit.");
    }

    const block = response.content.find(
      (b): b is Anthropic.ToolUseBlockParam => b.type === "tool_use" && b.name === SAVE_ITINERARY.name,
    );
    const result = checkAnswer(block, request);
    if ("plan" in result) {
      return { itinerary: withTotals(result.plan), attempts: attempt, usage };
    }

    lastProblem = result.problem;
    // Tell the model what was wrong. After a tool call the API expects a
    // tool_result for each call, so the problem goes there.
    const calls = response.content.filter((b) => b.type === "tool_use");
    messages.push({
      role: "user",
      content:
        calls.length > 0
          ? calls.map((c) => ({
              type: "tool_result" as const,
              tool_use_id: c.id,
              is_error: true,
              content: `${result.problem}\nCall save_itinerary again with a fixed plan.`,
            }))
          : result.problem,
    });
  }

  throw new Error(`No valid itinerary after ${MAX_ATTEMPTS} attempts. Last problem: ${lastProblem}`);
}
