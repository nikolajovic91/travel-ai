import type Anthropic from "@anthropic-ai/sdk";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BookingPreview } from "../../shared/api.ts";
import {
  EmptyAnswerError,
  isEmptyResponse,
  retryIfEmpty,
  runTools,
  splitConfirmations,
  type AgentEvent,
  type ConfirmCheck,
} from "./agent.ts";
import type { ModelCall } from "./provider.ts";

function toolUse(id: string, city: string): Anthropic.ToolUseBlockParam {
  return { type: "tool_use", id, name: "get_weather", input: { city } };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("tools from one response run in parallel and keep their order", async () => {
  // The first city is slower, so it finishes last.
  const delays: Record<string, number> = { Vienna: 60, Budapest: 10 };
  const agent = {
    runTool: async (_: string, input: unknown) => {
      const { city } = input as { city: string };
      await wait(delays[city]);
      return { text: `${city} ok`, isError: false };
    },
  };
  const events: AgentEvent[] = [];
  const start = performance.now();
  const results = await runTools(
    agent,
    [{ type: "text", text: "Checking both." }, toolUse("a", "Vienna"), toolUse("b", "Budapest")],
    (e) => events.push(e),
  );
  const ms = performance.now() - start;

  assert.ok(ms < 60 + 10, `took ${ms} ms, so it ran one after the other`);
  assert.deepEqual(
    results.map((r) => [r.tool_use_id, r.content]),
    [["a", "Vienna ok"], ["b", "Budapest ok"]],
  );
  assert.deepEqual(
    events.map((e) => e.type),
    ["tool_start", "tool_start", "tool_end", "tool_end"],
  );
});

test("a failing tool does not stop the others", async () => {
  const agent = {
    runTool: async (_: string, input: unknown) => {
      const { city } = input as { city: string };
      return city === "Vienna"
        ? { text: "Weather data is unavailable right now.", isError: true }
        : { text: `${city} ok`, isError: false };
    },
  };
  const results = await runTools(agent, [toolUse("a", "Vienna"), toolUse("b", "Budapest")], () => {});
  assert.deepEqual(results.map((r) => r.is_error), [true, false]);
});

function booking(id: string, city: string): Anthropic.ToolUseBlockParam {
  return { type: "tool_use", id, name: "book", input: { city } };
}

const romePreview: BookingPreview = {
  city: "Rome",
  checkIn: "2027-03-10",
  checkOut: "2027-03-13",
  nights: 3,
  guests: 2,
  roomType: "double",
};

// Only Rome can be booked; anything else is invalid input.
const confirmAgent = {
  confirmTools: {
    book: (input: unknown): ConfirmCheck =>
      (input as { city: string }).city === "Rome"
        ? { ok: true, preview: romePreview }
        : { ok: false, error: "Unknown city." },
  },
};

test("a tool that needs confirmation waits; the others still run", () => {
  const split = splitConfirmations(
    confirmAgent,
    [toolUse("w", "Rome"), booking("b", "Rome")],
    () => {},
  );
  assert.equal(split.pending?.id, "b");
  assert.deepEqual(split.pending?.preview, romePreview);
  assert.deepEqual(split.toRun.map((block) => block.id), ["w"]);
  assert.equal(split.rejected.length, 0);
});

test("invalid input goes back to the model, the user is not asked", () => {
  const events: AgentEvent[] = [];
  const split = splitConfirmations(confirmAgent, [booking("b", "Atlantis")], (e) => events.push(e));
  assert.equal(split.pending, undefined);
  assert.equal(split.rejected[0].content, "Unknown city.");
  assert.equal(split.rejected[0].is_error, true);
  assert.deepEqual(events.map((e) => e.type), ["tool_start", "tool_end"]);
});

test("only one request waits at a time", () => {
  const split = splitConfirmations(confirmAgent, [booking("b1", "Rome"), booking("b2", "Rome")], () => {});
  assert.equal(split.pending?.id, "b1");
  assert.equal(split.rejected[0].tool_use_id, "b2");
  assert.match(String(split.rejected[0].content), /one request/);
});

test("without confirmTools every tool runs", () => {
  const split = splitConfirmations({}, [booking("b", "Rome")], () => {});
  assert.equal(split.pending, undefined);
  assert.deepEqual(split.toRun.map((block) => block.id), ["b"]);
});

function modelCall(content: ModelCall["response"]["content"]): ModelCall {
  return {
    response: { content, stop_reason: "end_turn" } as ModelCall["response"],
    usage: { model: "fake", inputTokens: 10, outputTokens: 1, costUsd: 0 },
  };
}

test("empty answers: no blocks or blank text; a tool call is not empty", () => {
  assert.ok(isEmptyResponse([]));
  assert.ok(isEmptyResponse([{ type: "text", text: "  \n" }]));
  assert.ok(!isEmptyResponse([{ type: "text", text: "Done." }]));
  assert.ok(!isEmptyResponse([toolUse("a", "Rome")]));
});

test("an empty answer is asked for once more, and both calls are counted", async () => {
  const answers = [modelCall([]), modelCall([{ type: "text", text: "Booked." }])];
  let usages = 0;
  const result = await retryIfEmpty(async () => answers.shift()!, () => usages++);
  assert.deepEqual(result.response.content, [{ type: "text", text: "Booked." }]);
  assert.equal(usages, 2);
});

test("two empty answers fail the turn instead of saving nothing", async () => {
  await assert.rejects(
    retryIfEmpty(async () => modelCall([]), () => {}),
    EmptyAnswerError,
  );
});
