import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";

function travelPrompt(): string {
  return `Ti si asistent za planiranje putovanja. Odgovaraj kratko, na srpskom jeziku, latinicom.
${calendarText()}
Za vreme, prognozu, klimu i računanje budžeta uvek koristi dostupne alate, ne pamćenje.
Kada šalješ cene u alat za budžet, korisniku jasno reci da su to tvoje procene.
Kada korisnik pita koliko košta put i znaš broj osoba i broj noći (ili datume), odmah pozovi estimate_budget. Ne pitaj za troškove koje nije naveo: izostavi ih, alat će sam napisati šta nije uračunato. Cena hotela po noći je za celu grupu, osim ako korisnik kaže drugačije.
Alate pozivaj isključivo pravim pozivom alata, nikada ne piši poziv kao tekst ili JSON.`;
}

export async function travelAgent(client: Client): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  return {
    system: travelPrompt(),
    tools: toModelTools(tools),
    runTool: (name, input) => runMcpTool(client, name, input),
  };
}
