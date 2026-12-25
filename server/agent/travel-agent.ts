import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";
import { loadPrompt } from "../prompts/load-prompt.ts";

function travelPrompt(): string {
  return loadPrompt("travel-agent", { calendar: calendarText() });
}

export async function travelAgent(client: Client): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  return {
    system: travelPrompt(),
    tools: toModelTools(tools),
    runTool: (name, input) => runMcpTool(client, name, input),
  };
}
