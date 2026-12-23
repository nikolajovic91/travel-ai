/**
 * Measures what each type of question costs: model calls, tool calls, tokens,
 * time and price. Runs every question several times and prints the averages
 * per type as a Markdown table. Each run also prints which tools were called
 * and the start of the answer, so the numbers can be checked against what the
 * model actually did.
 *
 *   npm run measure                          # Ollama, free
 *   AGENT_PROVIDER=claude npm run measure    # Claude, costs money
 *   MEASURE_RUNS=3 npm run measure           # fewer runs
 *
 * Each run writes a report to docs/measurements/ and adds a row to
 * docs/measurements/README.md, so runs can be compared later.
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { runAgent } from "./agent.ts";
import { connectTravelTools } from "./mcp-tools.ts";
import { providerName } from "./provider.ts";
import { travelAgent } from "./travel-agent.ts";

const RUNS = Number(process.env.MEASURE_RUNS ?? 5);

// Every question gives the tools what they need, so we measure the agent
// doing the full job. Budget questions include prices, because
// estimate_budget only sums prices it is given (without them the agent
// should ask, see the "budget without details" eval).
const questions: Record<string, string[]> = {
  weather: [
    "What's the weather in Paris on Saturday?",
    "Will it rain in Lisbon this weekend?",
  ],
  budget: [
    "How much will 3 nights in Vienna cost me if I travel alone and the hotel is 100€ per night?",
    "The two of us are going to Prague for 4 nights. The hotel is 90€ per night, the flight 150€ per person. How much will that cost us?",
  ],
  combined: [
    "The two of us are choosing between Rome and Paris for 4 nights in May. The hotel is 90€ per night in Rome and 130€ in Paris, flights are 150€ per person to either. Which is cheaper, and where is it warmer in May?",
    "I'm going alone for 3 nights in March, Vienna or Budapest. The hotel is 80€ per night in Vienna and 50€ in Budapest. Which one is warmer, and how much would each cost?",
  ],
};

/** What one run of one question used. */
interface RunUsage {
  model: string;
  modelCalls: number;
  tools: string[];
  inputTokens: number;
  outputTokens: number;
  seconds: number;
  costUsd: number;
  answer: string;
}

/** Everything printed, so the same text goes into the report file. */
const output: string[] = [];
function log(line: string) {
  console.log(line);
  output.push(line);
}

const client = await connectTravelTools();

async function runOnce(question: string): Promise<RunUsage> {
  const run: RunUsage = {
    model: "",
    modelCalls: 0,
    tools: [],
    inputTokens: 0,
    outputTokens: 0,
    seconds: 0,
    costUsd: 0,
    answer: "",
  };
  const start = performance.now();
  await runAgent(
    await travelAgent(client),
    [{ role: "user", content: question }],
    (event) => {
      if (event.type === "text") run.answer += event.text;
      if (event.type === "tool_start") run.tools.push(event.name);
      if (event.type !== "usage") return;
      run.model = event.usage.model;
      run.modelCalls += 1;
      run.inputTokens += event.usage.inputTokens;
      run.outputTokens += event.usage.outputTokens;
      run.costUsd += event.usage.costUsd;
    },
  );
  run.seconds = (performance.now() - start) / 1000;
  return run;
}

/** First characters of the answer on one line, to see what the model did. */
function preview(answer: string): string {
  const line = answer.replace(/\s+/g, " ").trim();
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}

type NumberKey = "modelCalls" | "inputTokens" | "outputTokens" | "seconds" | "costUsd";

const average = (runs: RunUsage[], key: NumberKey) =>
  runs.reduce((sum, run) => sum + run[key], 0) / runs.length;

const averageTools = (runs: RunUsage[]) =>
  runs.reduce((sum, run) => sum + run.tools.length, 0) / runs.length;

const rows: string[] = [];
let model = "";
try {
  // Warm-up, not counted: the first call loads the model into GPU memory on
  // Ollama and processes the whole prompt with an empty cache.
  const warmUp = await runOnce(questions.weather[0]);
  log(`warm-up (not counted): ${warmUp.seconds.toFixed(1)} s`);

  for (const [type, list] of Object.entries(questions)) {
    const runs: RunUsage[] = [];
    let failed = 0;
    for (const [q, question] of list.entries()) {
      for (let i = 1; i <= RUNS; i++) {
        const label = `${type} q${q + 1} ${i}/${RUNS}`;
        try {
          const run = await runOnce(question);
          runs.push(run);
          model = run.model;
          log(
            `${label}: ${run.modelCalls} model calls, tools [${run.tools.join(", ") || "none"}], ` +
              `${run.inputTokens} in, ${run.outputTokens} out, ${run.seconds.toFixed(1)} s, ` +
              `$${run.costUsd.toFixed(5)}\n    "${preview(run.answer)}"`,
          );
        } catch (error) {
          // A failed run is counted, but left out of the averages.
          failed += 1;
          const message = error instanceof Error ? error.message : String(error);
          log(`${label}: failed (${message})`);
        }
      }
    }
    if (runs.length === 0) {
      rows.push(`| ${type} | all ${failed} runs failed | | | | | | |`);
      continue;
    }
    rows.push(
      `| ${type} | ${average(runs, "modelCalls").toFixed(1)} | ` +
        `${averageTools(runs).toFixed(1)} | ` +
        `${Math.round(average(runs, "inputTokens"))} | ` +
        `${Math.round(average(runs, "outputTokens"))} | ` +
        `${average(runs, "seconds").toFixed(1)} | ` +
        `$${average(runs, "costUsd").toFixed(5)} | ` +
        `${runs.length}${failed ? ` (+${failed} failed)` : ""} |`,
    );
  }
} finally {
  await client.close();
}

const header = `${providerName()}, ${RUNS} runs per question, averages per run`;
const table = [
  "| type | model calls | tool calls | input tokens | output tokens | seconds | cost | runs |",
  "|---|---|---|---|---|---|---|---|",
  ...rows,
];
const ollama = providerName().startsWith("Ollama");
const note = ollama
  ? "Input tokens on Ollama count only new tokens (KV cache), so they can't be compared with Claude."
  : "";

console.log(`\n${header}\n`);
for (const line of table) console.log(line);
if (note) console.log(`\n${note}`);

// Report file: one per run, named by date, time and model.
const now = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
const provider = ollama ? "ollama" : (process.env.AGENT_PROVIDER ?? "ollama");
const fileName = `${date}-${time}-${provider}-${model || "unknown"}.md`;
const dir = new URL("../../docs/measurements/", import.meta.url);
mkdirSync(dir, { recursive: true });

writeFileSync(
  new URL(fileName, dir),
  [
    `# Usage by question type: ${model}, ${date} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    "",
    `\`npm run measure\` (server/agent/measure-usage.ts). ${header}. One warm-up run not counted.`,
    "",
    ...table,
    "",
    ...(note ? [note, ""] : []),
    "## What the answers showed",
    "",
    "(Fill in after reading the answers below.)",
    "",
    "## Full output",
    "",
    "```",
    ...output,
    "```",
    "",
  ].join("\n"),
);

// Index: one row per run, to compare runs side by side.
const index = new URL("README.md", dir);
if (!existsSync(index)) {
  writeFileSync(
    index,
    [
      "# Measurements",
      "",
      "Every `npm run measure` adds a row. Seconds and cost are averages per run (one question, one answer).",
      "",
      "| date | model | runs | weather s | budget s | combined s | combined tool calls | combined cost | report |",
      "|---|---|---|---|---|---|---|---|---|",
      "",
    ].join("\n"),
  );
}
const column = (type: string, n: number) =>
  rows.find((row) => row.startsWith(`| ${type} |`))?.split("|")[n].trim() ?? "-";
appendFileSync(
  index,
  `| ${date} ${pad(now.getHours())}:${pad(now.getMinutes())} | ${model} | ${RUNS} | ` +
    `${column("weather", 6)} | ${column("budget", 6)} | ${column("combined", 6)} | ` +
    `${column("combined", 3)} | ${column("combined", 7)} | [${fileName}](${fileName}) |\n`,
);
console.log(`\nReport saved to docs/measurements/${fileName}`);
