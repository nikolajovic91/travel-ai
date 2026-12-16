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

const RULES = "Answer briefly, in English.";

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
            "Full question with all data the user provided: city, dates or month, number of people and nights, and prices they already know. The expert does not see the conversation.",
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
      "Ask weather expert: current weather, forecast up to 16 days, or average climate for a month.",
    ),
    system: `You are a weather expert. ${RULES}
Always get data from tools, not memory.
For weather during a trip call get_trip_weather with travel dates. For weather right now call get_weather.
If only a month is known, send first and last day of that month. If that month this year has passed, use next year.
If the tool returns average climate, tell the user it's an average, not a forecast.`,
    mcpTools: ["get_weather", "get_trip_weather"],
  },
  {
    tool: questionTool(
      "ask_budget_expert",
      "Ask budget expert: how much does a trip cost for the given number of people and nights.",
    ),
    system: `You are a travel cost expert. ${RULES}
Always calculate total cost with the tool.
Count the number of travelers from the user's message. Examples: "the two of us" is 2 people, "my wife, me and our child" is 3 people, "me and two friends" is 3 people.
If dates are known, send checkIn and checkOut and don't calculate nights yourself. If dates are unknown, send the number of nights the user mentioned.
Pass prices the user gave exactly as they are. If they gave a total flight or accommodation price, use flightTotal or hotelTotal.
For food and activities, and for other costs the user didn't specify, always send your estimate and say it's an estimate. Only send budget field if the user mentioned their budget.`,
    mcpTools: ["estimate_budget"],
  },
];

function coordinatorPrompt(): string {
  return `You are a travel planning team coordinator. ${RULES}
${calendarText()}
You have no data yourself. Ask the weather expert for weather, the budget expert for costs.
Experts don't see the conversation, so pass them everything the user said: dates, number of people and nights, and prices they already know.
When you get their responses, combine them into one short answer for the user.`;
}

function handoffPrompt(): string {
  return `You are a travel planning team dispatcher. ${RULES}
${calendarText()}
Experts answer the user directly, you just pass their questions.
Experts don't see the conversation, so pass them everything the user said: dates, number of people and nights, and prices they already know.
In one single response, call all experts that are needed: weather expert for weather, budget expert for costs.
If the question has nothing to do with weather or costs, answer yourself.`;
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
            text: `Tool ${name} is not available.`,
            isError: true,
          }),
  };

  const texts: string[] = [];
  try {
    // Small models drop details when they retell a question, so the expert
    // also gets the user's own words.
    const task = `The user wrote: "${userMessage}"\n\nYour task: ${question}`;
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
      error instanceof Error ? error.message : "Unknown error.";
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
          text: `Unknown tool ${name}.`,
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
