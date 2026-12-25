import { providerName } from "../agent/provider.ts";
import { buildItinerary } from "../itinerary/build-itinerary.ts";
import type { ItineraryRequest } from "../itinerary/schema.ts";
import { loadedPrompts } from "../prompts/load-prompt.ts";

/**
 * Does POST /api/itinerary give valid JSON? Code checks only: the schema and
 * the number of days. Whether the plan is any good is a question for later.
 * Run with: npm run eval:itinerary (EVAL_RUNS=5 for more runs).
 */
const RUNS = Number(process.env.EVAL_RUNS ?? 3);

const requests: ItineraryRequest[] = [
  { city: "Rome", days: 1 },
  { city: "Paris", days: 2 },
  { city: "Lisbon", days: 3 },
  { city: "Vienna", days: 3, interests: "museums and coffee houses" },
  { city: "Belgrade", days: 2, interests: "nightlife and local food" },
  { city: "Athens", days: 3, interests: "travelling with a 6-year-old" },
  { city: "Barcelona", days: 4 },
  { city: "Prague", days: 5 },
];

const counts = { firstTry: 0, afterRetry: 0, failed: 0 };
const startedAt = Date.now();

console.log(`Agent: ${providerName()}`);
console.log(`Running ${requests.length} itinerary requests, each ${RUNS} times.\n`);

for (const request of requests) {
  const label = `${request.city}, ${request.days} day(s)${request.interests ? `, "${request.interests}"` : ""}`;
  process.stdout.write(`${label} `);
  const failures: string[] = [];
  for (let run = 0; run < RUNS; run++) {
    try {
      const { attempts } = await buildItinerary(request);
      if (attempts === 1) {
        counts.firstTry++;
        process.stdout.write("✓");
      } else {
        counts.afterRetry++;
        process.stdout.write("↻");
      }
    } catch (error) {
      counts.failed++;
      process.stdout.write("✗");
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  console.log();
  for (const failure of failures) {
    console.log(`   ✗ ${failure.trim().replace(/\s+/g, " ").slice(0, 300)}`);
  }
}

const total = requests.length * RUNS;
const valid = counts.firstTry + counts.afterRetry;
const percent = (n: number) => `${Math.round((100 * n) / total)}%`;
console.log("\n=== Results ===  (✓ first try, ↻ valid after the retry, ✗ failed)");
console.log(`Valid: ${valid}/${total} (${percent(valid)})`);
console.log(`  first try:   ${counts.firstTry} (${percent(counts.firstTry)})`);
console.log(`  after retry: ${counts.afterRetry} (${percent(counts.afterRetry)})`);
console.log(`Failed: ${counts.failed}`);
console.log(`Prompts: ${loadedPrompts().join(", ")}`);
const seconds = (Date.now() - startedAt) / 1000;
console.log(`Time: ${Math.round(seconds)} s, ${(seconds / total).toFixed(1)} s per request`);
