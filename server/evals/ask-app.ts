import type Anthropic from "@anthropic-ai/sdk";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { runAgent, type AgentEvent } from "../agent/agent.ts";
import { runMcpTool } from "../agent/mcp-tools.ts";
import { callModel } from "../agent/provider.ts";
import { travelAgent } from "../agent/travel-agent.ts";
import { tryWeatherNow } from "../workflows/weather-now.ts";

export interface AppAnswer {
  /** "workflow" when the weather-now workflow answered, else "agent". */
  path: "workflow" | "agent";
  tools: string[];
  answer: string;
  /** Set when the run failed, e.g. two empty answers in a row. */
  error?: string;
  seconds: number;
}

/**
 * One question through the same path as the app: the weather-now workflow
 * first, then the single agent. Records tool calls as "name(input) → output".
 */
export async function askApp(
  client: Client,
  question: string,
  history: Anthropic.MessageParam[] = [],
): Promise<AppAnswer> {
  const tools: string[] = [];
  const runTool = async (name: string, input: unknown) => {
    const output = await runMcpTool(client, name, input);
    const said = output.text.replace(/\s+/g, " ").slice(0, 160);
    tools.push(`${name}(${JSON.stringify(input)}) → ${output.isError ? "ERROR: " : ""}${said}`);
    return output;
  };
  const start = performance.now();
  const seconds = () => Math.round((performance.now() - start) / 100) / 10;

  try {
    if (history.length === 0) {
      const routed = await tryWeatherNow(question, callModel, runTool);
      if (routed?.handled) return { path: "workflow", tools, answer: routed.answer, seconds: seconds() };
    }

    const agent = await travelAgent(client);
    agent.runTool = runTool;
    let answer = "";
    const onEvent = (event: AgentEvent) => {
      if (event.type === "text") answer += event.text;
      if (event.type === "confirm") {
        tools.push(`${event.name}(${JSON.stringify(event.preview)}) → waiting for the user to confirm`);
      }
    };
    await runAgent(agent, [...history, { role: "user", content: question }], onEvent);
    return { path: "agent", tools, answer: answer.trim(), seconds: seconds() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { path: "agent", tools, answer: "", error: message, seconds: seconds() };
  }
}
