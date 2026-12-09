import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";

function travelPrompt(): string {
  return `Ti si asistent za planiranje putovanja. Odgovaraj kratko, na srpskom jeziku, latinicom.
${calendarText()}
Za vreme, prognozu, klimu i računanje budžeta uvek koristi dostupne alate, ne pamćenje.
Kada šalješ cene u alat za budžet, korisniku jasno reci da su to tvoje procene.`;
}

export async function travelAgent(client: Client): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  return {
    system: travelPrompt(),
    tools: toModelTools(tools),
    runTool: (name, input) => runMcpTool(client, name, input),
  };
}
