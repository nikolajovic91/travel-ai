import type Anthropic from "@anthropic-ai/sdk";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { runAgent, type AgentEvent, type AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool, type ToolOutput } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";

interface Expert {
  tool: Anthropic.Tool;
  system: string;
  mcpTools: string[];
}

const RULES = "Odgovaraj kratko, na srpskom jeziku, latinicom.";

function questionTool(name: string, description: string): Anthropic.Tool {
  return {
    name,
    description,
    input_schema: {
      type: "object",
      properties: {
        question: {
          type: "string",
          description:
            "Celo pitanje sa svim podacima koje je korisnik dao: grad, datumi ili mesec, broj osoba i noći, i cene koje već zna. Stručnjak ne vidi razgovor.",
        },
      },
      required: ["question"],
    },
  };
}

const EXPERTS: Expert[] = [
  {
    tool: questionTool(
      "ask_weather_expert",
      "Pitaj stručnjaka za vreme: trenutno vreme, prognozu do 16 dana ili prosečnu klimu za mesec.",
    ),
    system: `Ti si stručnjak za vreme. ${RULES}
Podatke uvek uzimaj iz alata, ne iz pamćenja.
Za vreme tokom putovanja pozovi get_trip_weather sa datumima putovanja, a za vreme upravo sada get_weather.
Ako je poznat samo mesec, pošalji prvi i poslednji dan tog meseca. Ako je taj mesec ove godine već prošao, uzmi sledeću godinu.
Ako alat vrati prosečnu klimu, reci korisniku da je to prosek, a ne prognoza.`,
    mcpTools: ["get_weather", "get_trip_weather"],
  },
  {
    tool: questionTool(
      "ask_budget_expert",
      "Pitaj stručnjaka za budžet: koliko košta put za dati broj osoba i noći.",
    ),
    system: `Ti si stručnjak za troškove putovanja. ${RULES}
Ukupan iznos uvek računaj alatom.
Broj putnika prebroj iz poruke korisnika. Primeri: "nas dvoje" su 2 osobe, "žena, ja i dete" su 3 osobe, "ja i dva prijatelja" su 3 osobe.
Ako su poznati datumi, pošalji checkIn i checkOut i ne računaj noći sam. Ako datumi nisu poznati, pošalji broj noći koji je korisnik rekao.
Cene koje je korisnik dao prosledi tačno takve. Ako je dao ukupnu cenu leta ili smeštaja, koristi flightTotal ili hotelTotal.
Za hranu i aktivnosti, i za druge cene koje korisnik nije dao, uvek pošalji svoju procenu i reci da je to procena. Polje budget šalji samo ako je korisnik naveo svoj budžet.`,
    mcpTools: ["estimate_budget"],
  },
];

function coordinatorPrompt(): string {
  return `Ti si koordinator tima za planiranje putovanja. ${RULES}
${calendarText()}
Sam nemaš podatke. Za vreme pitaj stručnjaka za vreme, a za cene stručnjaka za budžet.
Stručnjaci ne vide razgovor, zato im prosledi sve što je korisnik rekao: datume, broj osoba i noći i cene koje već zna.
Kad dobiješ njihove odgovore, spoji ih u jedan kratak odgovor korisniku.`;
}

function handoffPrompt(): string {
  return `Ti si dispečer tima za planiranje putovanja. ${RULES}
${calendarText()}
Stručnjaci odgovaraju korisniku direktno, ti samo prosleđuješ pitanja.
Stručnjaci ne vide razgovor, zato im prosledi sve što je korisnik rekao: datume, broj osoba i noći i cene koje već zna.
U jednom istom odgovoru pozovi sve stručnjake koji su potrebni: za vreme stručnjaka za vreme, a za cene stručnjaka za budžet.
Ako pitanje nema veze sa vremenom ni cenama, odgovori sam.`;
}

async function askExpert(
  client: Client,
  allTools: Anthropic.Tool[],
  expert: Expert,
  userMessage: string,
  question: string,
  onEvent: (event: AgentEvent) => void,
  showText: (text: string) => void,
): Promise<ToolOutput> {
  const setup: AgentSetup = {
    system: `${expert.system}\n${calendarText()}`,
    tools: allTools.filter((tool) => expert.mcpTools.includes(tool.name)),
    runTool: (name, input) =>
      expert.mcpTools.includes(name)
        ? runMcpTool(client, name, input)
        : Promise.resolve({
            text: `Alat ${name} nije dostupan.`,
            isError: true,
          }),
  };

  const texts: string[] = [];
  try {
    // Small models drop details when they retell a question, so the expert
    // also gets the user's own words.
    const task = `Korisnik je napisao: "${userMessage}"\n\nTvoj zadatak: ${question}`;
    await runAgent(setup, [{ role: "user", content: task }], (event) => {
      if (event.type === "text") {
        showText(texts.length === 0 ? `\n\n${event.text}` : event.text);
        texts.push(event.text);
      } else {
        onEvent(event);
      }
    });
    return { text: texts.join(""), isError: false };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Nepoznata greška.";
    return { text: message, isError: true };
  }
}

export async function teamAgent(
  client: Client,
  onEvent: (event: AgentEvent) => void,
  userMessage: string,
  handoff = false,
): Promise<AgentSetup> {
  const { tools } = await client.listTools();
  const allTools = toModelTools(tools);
  // In handoff mode the experts' text goes straight to the user.
  let wroteText = false;
  const showText = (text: string) => {
    if (!handoff) return;
    onEvent({ type: "text", text: wroteText ? text : text.trimStart() });
    wroteText = true;
  };

  return {
    system: handoff ? handoffPrompt() : coordinatorPrompt(),
    tools: EXPERTS.map((expert) => expert.tool),
    stopAfterTools: handoff,
    runTool: (name, input) => {
      const expert = EXPERTS.find((item) => item.tool.name === name);
      if (!expert) {
        return Promise.resolve({
          text: `Nepoznat alat ${name}.`,
          isError: true,
        });
      }
      const { question } = input as { question: string };
      return askExpert(
        client,
        allTools,
        expert,
        userMessage,
        question,
        onEvent,
        showText,
      );
    },
  };
}
