import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { runAgent } from "../agent/agent.ts";
import { connectTravelTools } from "../agent/mcp-tools.ts";
import { travelAgent } from "../agent/travel-agent.ts";
import { cases, type EvalCase } from "./cases.ts";
import { judge } from "./judge.ts";

/** Koliko puta puštamo svako pitanje. Menja se sa EVAL_RUNS=5 npm run eval */
const RUNS = Number(process.env.EVAL_RUNS ?? 3);

/** Samo pitanja čije ime sadrži ovaj tekst, npr. EVAL_FILTER=budžet */
const FILTER = process.env.EVAL_FILTER?.toLowerCase();
const selected = FILTER
  ? cases.filter((c) => c.name.toLowerCase().includes(FILTER))
  : cases;

/** Jedan poziv alata koji je agent napravio tokom odgovora. */
interface ToolCall {
  name: string;
  input: Record<string, unknown>;
}

/** Ishod jednog pokretanja jednog pitanja. */
interface RunResult {
  failure: string | null; // null znači da je prošao
  calls: ToolCall[];
  answer: string;
}

/** Da li poziv ima sve očekivane argumente. */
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

/**
 * Vraća null ako je prošao, ili razlog zašto je pao.
 * Prvo jeftine provere kodom, pa tek onda sudija (spor, i sam može da pogreši).
 */
async function check(
  testCase: EvalCase,
  calls: ToolCall[],
  answer: string,
): Promise<string | null> {
  const { tool, input, noTools, judge: criterion } = testCase.expect;
  const called = calls.map((call) => call.name).join(", ") || "nijedan";

  if (noTools && calls.length > 0) {
    return `nije smeo da zove alate (pozvao: ${called})`;
  }

  if (tool) {
    const allowed = Array.isArray(tool) ? tool : [tool];
    const rightTool = calls.filter((call) => allowed.includes(call.name));
    if (rightTool.length === 0) {
      return `nije pozvao ${allowed.join(" ili ")} (pozvao: ${called})`;
    }
    if (input && !rightTool.some((call) => inputMatches(call.input, input))) {
      const got = rightTool.map((call) => JSON.stringify(call.input)).join(" | ");
      return `pogrešni argumenti: ${got}`;
    }
  }

  if (criterion) {
    const verdict = await judge(testCase.question, answer, criterion);
    if (!verdict.pass) return `sudija: ${verdict.reason}`;
  }
  return null;
}

/** Pusti jedno pitanje kroz agenta, jednom. */
async function runOnce(client: Client, testCase: EvalCase): Promise<RunResult> {
  const agent = await travelAgent(client);

  // "Prisluškujemo" alate: zapamtimo svaki poziv, pa ga prosledimo
  // pravom alatu, tako da agent radi potpuno isto kao u aplikaciji.
  const calls: ToolCall[] = [];
  const realRunTool = agent.runTool;
  agent.runTool = (name, input) => {
    calls.push({ name, input: input as Record<string, unknown> });
    return realRunTool(name, input);
  };

  let answer = "";
  try {
    await runAgent(
      agent,
      [{ role: "user", content: testCase.question }],
      (event) => {
        if (event.type === "text") answer += event.text;
      },
    );
    return { failure: await check(testCase, calls, answer), calls, answer };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { failure: `agent je pukao: ${message}`, calls, answer };
  }
}

function formatCalls(calls: ToolCall[]): string {
  return (
    calls.map((c) => `${c.name}(${JSON.stringify(c.input)})`).join(", ") ||
    "nijedan"
  );
}

const client = await connectTravelTools();
try {
  console.log(`Pokrećem ${selected.length} pitanja, svako ${RUNS} puta.\n`);
  const summary: { name: string; passed: number }[] = [];

  for (const testCase of selected) {
    // Ista pitanja pokrećemo više puta jer model ne odgovara uvek isto.
    process.stdout.write(`${testCase.name} `);
    const results: RunResult[] = [];
    for (let run = 0; run < RUNS; run++) {
      const result = await runOnce(client, testCase);
      results.push(result);
      process.stdout.write(result.failure ? "✗" : "✓");
    }
    console.log();

    // Pokažemo detalje samo za pokretanja koja su pala.
    for (const result of results.filter((r) => r.failure)) {
      console.log(`   ✗ ${result.failure}`);
      console.log(`     alati: ${formatCalls(result.calls)}`);
      console.log(`     odgovor: ${result.answer.trim().replace(/\s+/g, " ").slice(0, 200)}`);
    }

    const passed = results.filter((r) => !r.failure).length;
    summary.push({ name: testCase.name, passed });
  }

  // Tabela na kraju: koliko je puta svako pitanje prošlo.
  console.log("\n=== Rezultat ===");
  const width = Math.max(...summary.map((s) => s.name.length));
  for (const { name, passed } of summary) {
    const mark = passed === RUNS ? "✅" : passed === 0 ? "❌" : "⚠️ ";
    console.log(`${mark} ${name.padEnd(width)}  ${passed}/${RUNS}`);
  }
  const total = summary.reduce((sum, s) => sum + s.passed, 0);
  const max = summary.length * RUNS;
  console.log(`\nUkupno: ${total}/${max} (${Math.round((100 * total) / max)}%)`);
} finally {
  await client.close();
}
