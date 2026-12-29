/**
 * Judge calibration: does the LLM judge agree with a person?
 *
 *   npm run judge-calibration            # 1. answers + the judge's verdicts (hidden)
 *   (fill in "Your verdict:" in docs/error-analysis/judge-calibration.md)
 *   npm run judge-calibration -- compare # 2. agreement and every disagreement
 *
 * Step 1 runs every eval case that has a judge criterion and no history,
 * a few times each, through the app's path. The judge's verdicts go to a
 * separate JSON file, so the person rates without seeing them.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { connectTravelTools } from "../agent/mcp-tools.ts";
import { providerName } from "../agent/provider.ts";
import { askApp } from "./ask-app.ts";
import { cases } from "./cases.ts";
import { judge } from "./judge.ts";
import { readRatings } from "./ratings.ts";

const RUNS = Number(process.env.CALIBRATION_RUNS ?? 3);
const DIR = "docs/error-analysis";
const RATINGS = `${DIR}/judge-calibration.md`;
const VERDICTS = `${DIR}/judge-verdicts.json`;

interface JudgeVerdict {
  id: number;
  case: string;
  pass: boolean;
  reason: string;
}

async function collect() {
  const judged = cases.filter((c) => c.expect.judge && !c.history);
  const client = await connectTravelTools();
  const lines = [
    `# Judge calibration (${new Date().toISOString().slice(0, 10)}, ${providerName()})`,
    "",
    "For each answer, decide whether it meets the **criterion**, literally, as the judge is told to. Write YES or NO after **Your verdict:**. Don't look at judge-verdicts.json before you finish.",
    "",
  ];
  const verdicts: JudgeVerdict[] = [];
  let id = 0;
  try {
    for (const testCase of judged) {
      const criterion = testCase.expect.judge!;
      for (let run = 1; run <= RUNS; run++) {
        id++;
        const result = await askApp(client, testCase.question);
        const answer = result.answer || "(empty)";
        const verdict = await judge(testCase.question, answer, criterion);
        verdicts.push({ id, case: testCase.name, pass: verdict.pass, reason: verdict.reason });
        console.log(`${id}. ${testCase.name}, run ${run}`);

        lines.push(`## ${id}. ${testCase.name}`, "");
        lines.push(`**Question:** ${testCase.question}`, "");
        lines.push(`**Criterion:** ${criterion}`, "");
        lines.push("**Answer:**", "", answer.split("\n").map((l) => `> ${l}`).join("\n"), "");
        lines.push("**Your verdict:** ", "");
      }
    }
  } finally {
    await client.close();
  }
  mkdirSync(DIR, { recursive: true });
  writeFileSync(RATINGS, lines.join("\n"));
  writeFileSync(VERDICTS, JSON.stringify(verdicts, null, 2) + "\n");
  console.log(`\nWrote ${RATINGS} (${id} answers). Fill in your verdicts, then run with "compare".`);
}

function compare() {
  if (!existsSync(RATINGS) || !existsSync(VERDICTS)) {
    console.error("Run npm run judge-calibration first.");
    process.exit(1);
  }
  const ratings = readRatings(readFileSync(RATINGS, "utf8"));
  const verdicts: JudgeVerdict[] = JSON.parse(readFileSync(VERDICTS, "utf8"));
  const rated = verdicts.filter((v) => ratings.has(v.id));
  if (rated.length === 0) {
    console.error(`No verdicts found in ${RATINGS}. Write YES or NO after "**Your verdict:**".`);
    process.exit(1);
  }

  const agree = rated.filter((v) => v.pass === ratings.get(v.id));
  const falsePass = rated.filter((v) => v.pass && !ratings.get(v.id));
  const falseFail = rated.filter((v) => !v.pass && ratings.get(v.id));
  const percent = Math.round((agree.length / rated.length) * 100);

  console.log(`Rated: ${rated.length} of ${verdicts.length}`);
  console.log(`Agreement: ${agree.length}/${rated.length} (${percent}%)`);
  console.log(`Judge said YES, you said NO (false pass): ${falsePass.length}`);
  console.log(`Judge said NO, you said YES (false fail): ${falseFail.length}`);
  for (const v of [...falsePass, ...falseFail]) {
    console.log(`\n  #${v.id} ${v.case}: judge ${v.pass ? "YES" : "NO"}, you ${ratings.get(v.id) ? "YES" : "NO"}`);
    console.log(`     judge's reason: ${v.reason}`);
  }
}

if (process.argv[2] === "compare") compare();
else await collect();
