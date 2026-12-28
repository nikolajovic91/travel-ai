import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";
import { loadPrompt } from "../prompts/load-prompt.ts";
import { BOOKING_TOOL, bookingTool, checkBooking } from "../booking/booking.ts";

function travelPrompt(): string {
  return loadPrompt("travel-agent", { calendar: calendarText() });
}

export async function travelAgent(client: Client): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  return {
    system: travelPrompt(),
    // The booking tool is ours, not an MCP tool: it writes to our database,
    // and only after the user confirms.
    tools: [...toModelTools(tools), bookingTool],
    runTool: (name, input) => runMcpTool(client, name, input),
    confirmTools: { [BOOKING_TOOL]: (input) => checkBooking(input, new Date()) },
  };
}
