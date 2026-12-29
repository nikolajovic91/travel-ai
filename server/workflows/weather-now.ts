import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ModelCall, ModelUsage } from "../agent/provider.ts";
import type { ToolOutput } from "../agent/mcp-tools.ts";
import { loadPrompt } from "../prompts/load-prompt.ts";

/**
 * "What's the weather in Rome right now?" as a workflow instead of an agent:
 *
 *   router (one short model call) → get_weather (code calls it) → template (code)
 *
 * The model only decides where the question goes. Code picks the tool and
 * writes the answer, so the number in the answer is always the tool's.
 * Anything else, or any doubt, goes to the agent.
 */

export const RouteDecision = z.object({
  intent: z.enum(["weather_now", "other"]),
  city: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe('The city, only for "weather_now".'),
});
export type RouteDecision = z.infer<typeof RouteDecision>;

const schema: Record<string, unknown> = { ...z.toJSONSchema(RouteDecision) };
delete schema.$schema;

export const ROUTE_TOOL: Anthropic.Tool = {
  name: "route_question",
  description: "Says where the user's question goes. Call it once; don't answer the question.",
  input_schema: schema as Anthropic.Tool.InputSchema,
};

type CallModel = (
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
  onText: (delta: string) => void,
) => Promise<ModelCall>;

export type Route = { intent: "weather_now"; city: string } | { intent: "other" };

/**
 * Reads the router's tool call. Anything unexpected (no call, wrong shape,
 * weather_now without a city) is "other": a wrong guess here would send the
 * question down the wrong path, while the agent can handle anything.
 */
export function readRoute(content: Anthropic.ContentBlockParam[]): Route {
  const block = content.find(
    (b): b is Anthropic.ToolUseBlockParam => b.type === "tool_use" && b.name === ROUTE_TOOL.name,
  );
  const parsed = RouteDecision.safeParse(block?.input);
  if (!parsed.success) return { intent: "other" };
  if (parsed.data.intent === "weather_now" && parsed.data.city) {
    return { intent: "weather_now", city: parsed.data.city };
  }
  return { intent: "other" };
}

export async function routeQuestion(
  question: string,
  call: CallModel,
): Promise<{ route: Route; usage: ModelUsage }> {
  const { response, usage } = await call(
    loadPrompt("router"),
    [{ role: "user", content: question }],
    [ROUTE_TOOL],
    () => {},
  );
  return { route: readRoute(response.content), usage };
}

/** get_weather says "Rome, Italy: 11°C, wind 10.7 km/h." */
export function formatWeatherNow(toolText: string): string {
  return `Right now in ${toolText}`;
}

/** Turn the workflow off to measure the agent alone: WEATHER_WORKFLOW=off. */
export const WEATHER_WORKFLOW_ON = process.env.WEATHER_WORKFLOW !== "off";

/**
 * A free check in code before the router: only a message that talks about the
 * weather pays for a router call. It may let through too much (a forecast, a
 * month), never too little, because the router decides after it.
 */
export function mentionsWeather(text: string): boolean {
  return /\b(weather|temperature|degrees|cold|hot|warm|rain\w*|snow\w*|sunny|wind\w*)\b|vreme|temperatur|stepen|hladno|toplo/i.test(
    text,
  );
}

export type WeatherNowResult =
  | { handled: true; answer: string; city: string; usage: ModelUsage }
  | { handled: false; reason: "routed to agent" | "tool error"; usage: ModelUsage };

/** The workflow for a message, or null when the message is not about the weather at all. */
export async function tryWeatherNow(
  question: string,
  call: CallModel,
  runTool: (name: string, input: unknown) => Promise<ToolOutput>,
): Promise<WeatherNowResult | null> {
  if (!WEATHER_WORKFLOW_ON || !mentionsWeather(question)) return null;
  return weatherNow(question, call, runTool);
}

export async function weatherNow(
  question: string,
  call: CallModel,
  runTool: (name: string, input: unknown) => Promise<ToolOutput>,
): Promise<WeatherNowResult> {
  const { route, usage } = await routeQuestion(question, call);
  if (route.intent !== "weather_now") return { handled: false, reason: "routed to agent", usage };

  const output = await runTool("get_weather", { city: route.city });
  // An unknown city or an outage: the agent explains it better than a template.
  if (output.isError) return { handled: false, reason: "tool error", usage };
  return { handled: true, answer: formatWeatherNow(output.text), city: route.city, usage };
}
