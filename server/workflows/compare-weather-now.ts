/**
 * Agent vs workflow for "the weather in X now", on the same questions.
 *
 *   npm run compare:weather-now                 # Ollama, 5 runs per question
 *   COMPARE_RUNS=10 npm run compare:weather-now
 *
 * For weather-now questions both paths run, and we compare: right city,
 * the number in the answer is the tool's, time, and model calls.
 * For other questions only the router runs: each one it sends to the
 * workflow is a misroute, the main risk of routing.
 */
import { runAgent, type AgentEvent } from "../agent/agent.ts";
import { connectTravelTools, runMcpTool } from "../agent/mcp-tools.ts";
import { callModel, providerName } from "../agent/provider.ts";
import { travelAgent } from "../agent/travel-agent.ts";
import { routeQuestion, weatherNow } from "./weather-now.ts";

const RUNS = Number(process.env.COMPARE_RUNS ?? 5);

/** Questions the workflow should take, with the city it should find. */
const weatherNowQuestions: { question: string; city: string }[] = [
  { question: "What's the weather in Rome right now?", city: "rome" },
  { question: "How cold is it in Oslo at the moment?", city: "oslo" },
  { question: "What's the temperature in Berlin now?", city: "berlin" },
  { question: "Kakvo je vreme u Beogradu sada?", city: "belgrade" },
];

/** Questions the router must leave to the agent. */
const otherQuestions = [
  "What's the weather in Paris on Saturday?",
  "Is it warmer in Rome or Oslo right now?",
  "How much are 3 nights in Vienna at 100€ a night?",
  "And in Madrid?",
];

interface PathResult {
  correct: boolean;
  seconds: number;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  note: string;
}

const seconds = (start: number) => (performance.now() - start) / 1000;
const temperatureIn = (text: string) => text.match(/-?\d+(\.\d+)?(?=°C)/)?.[0];
const sameCity = (got: string, expected: string) => {
  const city = got.toLowerCase();
  return city.includes(expected) || (expected === "belgrade" && city.includes("beograd"));
};

const client = await connectTravelTools();
const runTool = (name: string, input: unknown) => runMcpTool(client, name, input);

async function viaWorkflow(question: string, city: string): Promise<PathResult> {
  const start = performance.now();
  const result = await weatherNow(question, callModel, runTool);
  const time = seconds(start);
  const tokens = { inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens };
  if (!result.handled) {
    return { correct: false, seconds: time, modelCalls: 1, ...tokens, note: result.reason };
  }
  return {
    correct: sameCity(result.answer, city),
    seconds: time,
    modelCalls: 1,
    ...tokens,
    note: result.answer,
  };
}

async function viaAgent(question: string, city: string): Promise<PathResult> {
  const agent = await travelAgent(client);
  let toolText = "";
  let toolCity = "";
  agent.runTool = async (name, input) => {
    const output = await runTool(name, input);
    if (name === "get_weather" && !output.isError) {
      toolText = output.text;
      toolCity = String((input as { city?: string }).city ?? "");
    }
    return output;
  };

  let answer = "";
  let modelCalls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  const onEvent = (event: AgentEvent) => {
    if (event.type === "text") answer += event.text;
    if (event.type === "usage") {
      modelCalls++;
      inputTokens += event.usage.inputTokens;
      outputTokens += event.usage.outputTokens;
    }
  };
  const start = performance.now();
  try {
    await runAgent(agent, [{ role: "user", content: question }], onEvent);
  } catch (error) {
    return {
      correct: false,
      seconds: seconds(start),
      modelCalls,
      inputTokens,
      outputTokens,
      note: `crashed: ${String(error)}`,
    };
  }
  const time = seconds(start);

  const toolNumber = temperatureIn(toolText);
  const problems: string[] = [];
  if (!toolText) problems.push("did not call get_weather");
  else if (!sameCity(toolCity, city)) problems.push(`wrong city ${toolCity}`);
  if (toolNumber && !answer.includes(toolNumber)) problems.push(`answer lacks the tool's ${toolNumber}°C`);
  const note = problems.join(", ") || answer.trim().replace(/\s+/g, " ").slice(0, 100);
  return { correct: problems.length === 0, seconds: time, modelCalls, inputTokens, outputTokens, note };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Median time: the first call after Ollama loads a model can take 40 s and
// would pull an average far away from a normal run.
function summary(results: PathResult[]) {
  const n = results.length;
  const avg = (pick: (r: PathResult) => number) => results.reduce((s, r) => s + pick(r), 0) / n;
  return {
    correct: `${results.filter((r) => r.correct).length}/${n}`,
    seconds: median(results.map((r) => r.seconds)).toFixed(1),
    calls: avg((r) => r.modelCalls).toFixed(1),
    inputTokens: Math.round(avg((r) => r.inputTokens)),
    outputTokens: Math.round(avg((r) => r.outputTokens)),
  };
}

try {
  console.log(`Model: ${providerName()}, ${RUNS} runs per question\n`);
  const workflow: PathResult[] = [];
  const agent: PathResult[] = [];

  for (const { question, city } of weatherNowQuestions) {
    console.log(question);
    for (let run = 1; run <= RUNS; run++) {
      // One path at a time: both share the local GPU.
      const w = await viaWorkflow(question, city);
      const a = await viaAgent(question, city);
      workflow.push(w);
      agent.push(a);
      console.log(`  workflow ${w.correct ? "✓" : "✗"} ${w.seconds.toFixed(1)} s  ${w.note}`);
      console.log(`  agent    ${a.correct ? "✓" : "✗"} ${a.seconds.toFixed(1)} s, ${a.modelCalls} calls  ${a.note}`);
    }
  }

  console.log("\nOther questions (must go to the agent):");
  let misroutes = 0;
  let routed = 0;
  let routerInput = 0;
  let routerOutput = 0;
  for (const question of otherQuestions) {
    const marks: string[] = [];
    for (let run = 1; run <= RUNS; run++) {
      const { route, usage } = await routeQuestion(question, callModel);
      routed++;
      routerInput += usage.inputTokens;
      routerOutput += usage.outputTokens;
      if (route.intent === "weather_now") misroutes++;
      marks.push(route.intent === "weather_now" ? `✗(${route.city})` : "✓");
    }
    console.log(`  ${question}  ${marks.join(" ")}`);
  }

  const w = summary(workflow);
  const a = summary(agent);
  console.log("\n| Path | Right city and the tool's number | Median time | Model calls | Tokens in / out (avg) |");
  console.log("|---|---|---|---|---|");
  console.log(`| Agent | ${a.correct} | ${a.seconds} s | ${a.calls} | ${a.inputTokens} / ${a.outputTokens} |`);
  console.log(`| Workflow | ${w.correct} | ${w.seconds} s | ${w.calls} | ${w.inputTokens} / ${w.outputTokens} |`);
  console.log(`\nMisroutes: ${misroutes}/${routed} other questions sent to the workflow`);
  console.log(
    `Router cost on a question that goes on to the agent: ${Math.round(routerInput / routed)} in / ${Math.round(routerOutput / routed)} out tokens (avg)`,
  );
} finally {
  await client.close();
}
