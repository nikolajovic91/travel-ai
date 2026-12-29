import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { runAgent } from "../agent/agent.ts";
import { compactHistory, NO_SUMMARY, summarizeWithModel, withSummary } from "../agent/history.ts";
import { connectTravelTools, runMcpTool, type ToolOutput } from "../agent/mcp-tools.ts";
import { callModel, providerName, type ModelUsage } from "../agent/provider.ts";
import { teamAgent } from "../agent/team.ts";
import { travelAgent } from "../agent/travel-agent.ts";
import type { AgentEvent } from "../agent/agent.ts";
import { cases, outageCases, type EvalCase } from "./cases.ts";
import { judge } from "./judge.ts";
import { loadedPrompts } from "../prompts/load-prompt.ts";
import { tryWeatherNow, WEATHER_WORKFLOW_ON } from "../workflows/weather-now.ts";

/** How many times to run each question. Can be changed with EVAL_RUNS=5 npm run eval */
const RUNS = Number(process.env.EVAL_RUNS ?? 3);

/**
 * Which agent answers: "single" (default, the app's agent), "team"
 * (coordinator and experts) or "handoff" (experts answer the user directly).
 */
const AGENT = process.env.EVAL_AGENT ?? "single";
if (!["single", "team", "handoff"].includes(AGENT)) {
  console.error(`EVAL_AGENT must be single, team or handoff, not "${AGENT}".`);
  process.exit(1);
}

/** Only questions whose name contains this text, e.g. EVAL_FILTER=budget */
const FILTER = process.env.EVAL_FILTER?.toLowerCase();
/** OPEN_METEO_DOWN=1 simulates a weather outage and runs only the outage cases. */
const OUTAGE = process.env.OPEN_METEO_DOWN === "1";
const pool = OUTAGE ? outageCases : cases;
const selected = FILTER
  ? pool.filter((c) => c.name.toLowerCase().includes(FILTER))
  : pool;

/** One tool call made by the agent during a response. */
interface ToolCall {
  name: string;
  input: Record<string, unknown>;
  output: string;
  isError: boolean;
}

/** Result of running one question once. */
interface RunResult {
  failure: string | null; // null means it passed
  calls: ToolCall[];
  /** Team only: what the coordinator asked each expert. */
  handoffs: string[];
  answer: string;
  /** The summary the agent got instead of the older messages, if any. */
  summary: string | null;
}

/** Whether the call has all expected arguments. */
function inputMatches(
  actual: Record<string, unknown>,
  expected: Record<string, string | number>,
): boolean {
  return Object.entries(expected).every(([key, want]) => {
    const got = actual[key];
    if (typeof want === "string" && typeof got === "string") {
      return got.trim().toLowerCase() === want.toLowerCase();
    }
    return got === want;
  });
}

/** Dates at the start of forecast lines, e.g. "2026-12-19: 5°C to 11°C". */
function datesIn(output: string): string[] {
  return output.match(/^\d{4}-\d{2}-\d{2}/gm) ?? [];
}

function coversDates(output: string, dates: { start: string; end: string }): boolean {
  const days = datesIn(output);
  return days[0] === dates.start && days.at(-1) === dates.end;
}

/**
 * Returns null if it passed, or the reason why it failed.
 * Cheap checks first, then the judge (slow and fallible).
 */
async function check(
  testCase: EvalCase,
  calls: ToolCall[],
  answer: string,
): Promise<string | null> {
  const { tool, input, dates, noTools, forbidden, judge: criterion } = testCase.expect;
  const called = calls.map((call) => call.name).join(", ") || "none";

  if (noTools && calls.length > 0) {
    return `should not have called tools (called: ${called})`;
  }

  if (tool) {
    const allowed = Array.isArray(tool) ? tool : [tool];
    const rightTool = calls.filter((call) => allowed.includes(call.name));
    if (rightTool.length === 0) {
      return `did not call ${allowed.join(" or ")} (called: ${called})`;
    }
    if (input && !rightTool.some((call) => inputMatches(call.input, input))) {
      const got = rightTool.map((call) => JSON.stringify(call.input)).join(" | ");
      return `wrong arguments: ${got}`;
    }
    if (dates && !rightTool.some((call) => coversDates(call.output, dates))) {
      const got = rightTool
        .map((call) => {
          const days = datesIn(call.output);
          if (days.length) return `${days[0]}..${days.at(-1)}`;
          return `no dates, tool said: ${call.output.slice(0, 150)}`;
        })
        .join(" | ");
      return `wrong dates: expected ${dates.start}..${dates.end}, got ${got || "none"}`;
    }
  }

  const bad = forbidden && answer.match(forbidden);
  if (bad) return `answer contains "${bad[0]}"`;

  if (criterion) {
    const verdict = await judge(testCase.question, answer, criterion);
    if (!verdict.pass) return `judge: ${verdict.reason}`;
  }
  return null;
}

/** Run one question through the agent once. */
async function runOnce(client: Client, testCase: EvalCase): Promise<RunResult> {
  // We "listen" to MCP tools: remember each call and pass it to the real
  // tool, so the agent works exactly as in the app. In the team the experts
  // call them, so the team gets this as its tool runner.
  const calls: ToolCall[] = [];
  const handoffs: string[] = [];
  const record =
    (run: (name: string, input: unknown) => Promise<ToolOutput>) =>
    async (name: string, input: unknown) => {
      const output = await run(name, input);
      calls.push({
        name,
        input: input as Record<string, unknown>,
        output: output.text,
        isError: output.isError,
      });
      return output;
    };

  let answer = "";
  const onEvent = (event: AgentEvent) => {
    if (event.type === "text") answer += event.text;
    if (event.type === "usage") addUsage(event.usage);
    // A tool that waits for confirmation is not run, so record it here,
    // with the input as code checked and completed it.
    if (event.type === "confirm") {
      calls.push({
        name: event.name,
        input: { ...event.preview },
        output: "waiting for the user to confirm",
        isError: false,
      });
    }
  };

  let agent;
  if (AGENT === "single") {
    agent = await travelAgent(client);
    agent.runTool = record(agent.runTool);
  } else {
    agent = await teamAgent(
      client,
      onEvent,
      testCase.question,
      AGENT === "handoff",
      record((name, input) => runMcpTool(client, name, input)),
    );
    // Also keep what the coordinator asked, to tell its mistakes from the expert's.
    const askExpert = agent.runTool;
    agent.runTool = (name, input) => {
      handoffs.push(`${name}: ${(input as { question?: string }).question ?? JSON.stringify(input)}`);
      return askExpert(name, input);
    };
  }

  let summary: string | null = null;
  try {
    // The same path as the app: "the weather in X now" is answered by the
    // workflow; everything else goes on to the agent (WEATHER_WORKFLOW=off
    // measures the agent alone).
    if (AGENT === "single") {
      const routed = await tryWeatherNow(
        testCase.question,
        callModel,
        record((name, input) => runMcpTool(client, name, input)),
      );
      if (routed) addUsage(routed.usage);
      if (routed?.handled) {
        answer = routed.answer;
        return { failure: await check(testCase, calls, answer), calls, handoffs, answer, summary };
      }
    }

    // The same history handling as the app: a long history is summarized.
    const compacted = await compactHistory(
      [...(testCase.history ?? []), { role: "user", content: testCase.question }],
      NO_SUMMARY,
      (previous, older) => summarizeWithModel(previous, older, addUsage),
    );
    summary = compacted.summary;
    agent.system = withSummary(agent.system, summary);
    await runAgent(agent, compacted.messages, onEvent);
    return { failure: await check(testCase, calls, answer), calls, handoffs, answer, summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { failure: `agent crashed: ${message}`, calls, handoffs, answer, summary };
  }
}

function oneLine(text: string, max: number): string {
  return text.trim().replace(/\s+/g, " ").slice(0, max);
}

function formatCalls(calls: ToolCall[]): string {
  return (
    calls.map((c) => `${c.name}(${JSON.stringify(c.input)})`).join(", ") ||
    "none"
  );
}

// The judge runs on Ollama and is not counted: this is what the agent costs.
const usage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
function addUsage(call: ModelUsage): void {
  usage.inputTokens += call.inputTokens;
  usage.outputTokens += call.outputTokens;
  usage.costUsd += call.costUsd;
}
const startedAt = Date.now();

if (selected.length === 0) {
  console.error(`No eval case name contains "${FILTER}".`);
  process.exit(1);
}

const client = await connectTravelTools();
try {
  console.log(`Agent: ${providerName()}, ${AGENT}, weather-now workflow ${WEATHER_WORKFLOW_ON && AGENT === "single" ? "on" : "off"}`);
  if (OUTAGE) console.log("Open-Meteo simulated as down (OPEN_METEO_DOWN=1).");
  console.log(`Running ${selected.length} questions, each ${RUNS} times.\n`);
  const summary: { name: string; passed: number }[] = [];

  for (const testCase of selected) {
    // Run same questions multiple times because the model doesn't always respond the same way.
    process.stdout.write(`${testCase.name} `);
    const results: RunResult[] = [];
    for (let run = 0; run < RUNS; run++) {
      const result = await runOnce(client, testCase);
      results.push(result);
      process.stdout.write(result.failure ? "✗" : "✓");
    }
    console.log();

    // Show details only for failed runs.
    for (const result of results.filter((r) => r.failure)) {
      console.log(`   ✗ ${result.failure}`);
      for (const handoff of result.handoffs) console.log(`     asked ${oneLine(handoff, 200)}`);
      console.log(`     tools: ${formatCalls(result.calls)}`);
      // What each tool returned, so we can tell a failing tool from a model
      // that got good data and still answered badly.
      for (const call of result.calls) {
        const label = call.isError ? "tool error" : "tool said";
        console.log(`     ${label} (${call.name}): ${oneLine(call.output, 150)}`);
      }
      if (result.summary) console.log(`     summary: ${oneLine(result.summary, 300)}`);
      console.log(`     answer: ${oneLine(result.answer, 200)}`);
    }

    const passed = results.filter((r) => !r.failure).length;
    summary.push({ name: testCase.name, passed });
  }

  // Table at the end: how many times each question passed.
  console.log("\n=== Results ===");
  const width = Math.max(...summary.map((s) => s.name.length));
  for (const { name, passed } of summary) {
    const mark = passed === RUNS ? "✅" : passed === 0 ? "❌" : "⚠️ ";
    console.log(`${mark} ${name.padEnd(width)}  ${passed}/${RUNS}`);
  }
  const total = summary.reduce((sum, s) => sum + s.passed, 0);
  const max = summary.length * RUNS;
  console.log(`\nTotal: ${total}/${max} (${Math.round((100 * total) / max)}%)`);
  console.log(`Prompts: ${loadedPrompts().join(", ")}`);
  const seconds = (Date.now() - startedAt) / 1000;
  console.log(`Time: ${Math.round(seconds)} s, ${(seconds / max).toFixed(1)} s per run (judge included)`);
  console.log(
    `Agent tokens: ${usage.inputTokens} in, ${usage.outputTokens} out, cost $${usage.costUsd.toFixed(4)}`,
  );
} finally {
  await client.close();
}
