import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";

function travelPrompt(): string {
  return `You are a trip planning assistant. Answer briefly, in English.
${calendarText()}
For weather, forecasts, climate, and budget calculations always use available tools, not memory.
When you send prices to the budget tool, clearly tell the user these are your estimates.
When the user asks how much a trip costs and you know the number of people and nights (or dates), immediately call estimate_budget. Don't ask for costs they didn't mention: omit them, the tool will state what wasn't included. Hotel price per night is for the whole group unless the user says otherwise.
When the user names weekdays, like "from Saturday to Tuesday", they mean the coming ones: call the tool right away with the day names. Never ask for the year or the exact dates.
Call tools only with actual tool calls, never write a call as text or JSON.`;
}

export async function travelAgent(client: Client): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  return {
    system: travelPrompt(),
    tools: toModelTools(tools),
    runTool: (name, input) => runMcpTool(client, name, input),
  };
}
