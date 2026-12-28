import type Anthropic from "@anthropic-ai/sdk";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { runAgent, type AgentEvent, type AgentSetup } from "./agent.ts";
import { calendarText } from "./calendar.ts";
import { runMcpTool, type ToolOutput } from "./mcp-tools.ts";
import { toModelTools } from "./ollama-model.ts";
import { loadPrompt } from "../prompts/load-prompt.ts";

interface Expert {
  tool: Anthropic.Tool;
  system: string;
  mcpTools: string[];
}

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
            "Full question with all data the user provided: city, dates or month, number of nights, and prices they already know. Say who is traveling in the user's own words, like \"me and my brother's family\", and do not count the people yourself: the expert does. The expert does not see the conversation.",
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
    system: loadPrompt("weather-expert"),
    mcpTools: ["get_weather", "get_trip_weather"],
  },
  {
    tool: questionTool(
      "ask_budget_expert",
      "Ask budget expert: how much does a trip cost for the given number of people and nights.",
    ),
    system: loadPrompt("budget-expert"),
    mcpTools: ["estimate_budget"],
  },
];

function coordinatorPrompt(): string {
  return loadPrompt("coordinator", { calendar: calendarText() });
}

function handoffPrompt(): string {
  return loadPrompt("handoff", { calendar: calendarText() });
}

/** Runs one MCP tool. Evals pass their own to see the experts' tool calls. */
type RunMcp = (name: string, input: unknown) => Promise<ToolOutput>;

async function askExpert(
  runMcp: RunMcp,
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
        ? runMcp(name, input)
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
  runMcp: RunMcp = (name, input) => runMcpTool(client, name, input),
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
        runMcp,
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
