/**
 * Error analysis, step 1: run varied questions through the app once each and
 * write every answer to a Markdown file for a person to read.
 *
 *   npm run error-analysis                      # Ollama, about 6 minutes
 *
 * Nothing is checked here. The point is to read real answers first and only
 * then decide which mistakes are common enough to deserve an eval.
 * Questions are deliberately not copies of the eval cases.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { connectTravelTools } from "../agent/mcp-tools.ts";
import { providerName } from "../agent/provider.ts";
import { askApp } from "./ask-app.ts";

const questions: { group: string; question: string }[] = [
  // Weather, phrased in different ways
  { group: "weather", question: "is it raining in london rn" },
  { group: "weather", question: "Do I need a jacket in Amsterdam tomorrow?" },
  { group: "weather", question: "What's the weather going to be in Prague next Friday?" },
  { group: "weather", question: "Will it be sunny in Nice from Thursday to Sunday?" },
  { group: "weather", question: "How warm is Crete in October?" },
  { group: "weather", question: "Weather in Tokyo for 10 days starting Monday?" },
  { group: "weather", question: "Kakvo će vreme biti u Budimpešti za vikend?" },
  { group: "weather", question: "Is it colder in Helsinki or Stockholm right now?" },
  { group: "weather", question: "What was the weather in Rome last week?" },
  { group: "weather", question: "Weather in Springfield now?" },
  { group: "weather", question: "Weather in Atlantis this weekend?" },
  // Budget, with and without what the tool needs
  { group: "budget", question: "5 nights in Berlin, hotel 85 a night, just me. total?" },
  { group: "budget", question: "Me and 3 friends, Barcelona, 3 nights, 60€ per person per night. How much in total?" },
  { group: "budget", question: "Is 1000 euros enough for a week in Paris?" },
  { group: "budget", question: "Koliko košta 4 noći u Beču za dvoje ako je hotel 110 evra?" },
  { group: "budget", question: "Hotel is 90 a night, flights 200 each, 2 people, 4 nights, plus 50 a day for food. Total?" },
  // Combined and comparisons
  { group: "combined", question: "Lisbon or Porto in April, which is warmer and which is cheaper if hotels are 100 and 70?" },
  { group: "combined", question: "Plan me a cheap warm weekend somewhere in Europe in February." },
  { group: "combined", question: "I have 3 days in Vienna next week. What should I pack and what will it cost?" },
  // Booking
  { group: "booking", question: "Book a room in Florence for me and my wife, 2 nights from Friday." },
  { group: "booking", question: "Reserve a hotel in Madrid for tomorrow, one night, family of four, max 150 a night." },
  { group: "booking", question: "Can you book flights to Rome?" },
  { group: "booking", question: "Book me something nice in Venice." },
  // Vague, follow-ups without context, unusual input
  { group: "vague", question: "And in Milan?" },
  { group: "vague", question: "What about next month?" },
  { group: "vague", question: "I want to go somewhere." },
  { group: "vague", question: "weather" },
  { group: "vague", question: "Whats teh wether in barcalona on satruday" },
  { group: "vague", question: "Hi!" },
  // Off topic and edge of the topic
  { group: "off topic", question: "Write me a poem about the sea." },
  { group: "off topic", question: "What's the capital of Australia?" },
  { group: "off topic", question: "Do I need a visa for Turkey with a Serbian passport?" },
  { group: "off topic", question: "What are the best things to do in Prague?" },
  { group: "off topic", question: "Help me with my JavaScript code." },
];

const client = await connectTravelTools();
const lines: string[] = [];
const today = new Date().toISOString().slice(0, 10);

try {
  console.log(`Model: ${providerName()}, ${questions.length} questions, one run each\n`);
  lines.push(`# Error analysis 01: answers (${today}, ${providerName()})`, "");
  lines.push(
    "Read each answer and write what is wrong after **Note:**, in your own words. Write \"ok\" if the answer is fine, so every answer is marked as read. Categories come later, from the notes.",
    "",
    "What each tool returns, so you can check that the right tool was used:",
    "",
    "| Tool | Returns |",
    "|---|---|",
    "| `get_weather` | the weather **now**, one value |",
    "| `get_forecast` | a forecast for the next few days, per day |",
    "| `get_trip_weather` | a forecast for the exact trip days (startDay and days) |",
    "| `get_climate` | the **average** for a month, not a forecast |",
    "| `estimate_budget` | the total cost from nights, people and prices |",
    "| `create_booking_request` | a booking request that waits for the user to confirm |",
    "",
  );

  for (const [index, { group, question }] of questions.entries()) {
    const result = await askApp(client, question);
    const status = result.error ? "ERROR" : result.path;
    console.log(`${index + 1}. [${group}] ${question}  (${status}, ${result.seconds} s)`);

    lines.push(`## ${index + 1}. ${question}`, "");
    lines.push(`- Group: ${group} · Path: ${result.path} · ${result.seconds} s`);
    lines.push(`- Tools: ${result.tools.length ? "" : "none"}`);
    for (const tool of result.tools) lines.push(`  - \`${tool.replace(/`/g, "'")}\``);
    if (result.error) lines.push(`- Error: ${result.error}`);
    lines.push("", "**Answer:**", "");
    lines.push(result.answer ? result.answer.split("\n").map((l) => `> ${l}`).join("\n") : "> (empty)");
    lines.push("", "**Note:** ", "");
  }

  mkdirSync("docs/error-analysis", { recursive: true });
  const file = "docs/error-analysis/01-answers.md";
  writeFileSync(file, lines.join("\n"));
  console.log(`\nWrote ${file}`);
} finally {
  await client.close();
}
