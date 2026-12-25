import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import type { ModelCall } from "../agent/provider.ts";
import { buildItinerary } from "./build-itinerary.ts";

const ROME_DAY = {
  day: 1,
  title: "Ancient Rome",
  activities: [
    { time: "morning", name: "Colosseum", estimatedCostEur: 18 },
    { time: "afternoon", name: "Roman Forum", estimatedCostEur: 0.5 },
  ],
};

const NO_USAGE = { model: "test", inputTokens: 0, outputTokens: 0, costUsd: 0 };

function saveCall(input: unknown): ModelCall {
  return {
    response: {
      stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "call_1", name: "save_itinerary", input }],
    },
    usage: NO_USAGE,
  };
}

/** A fake model that gives the prepared answers in order and records what it was sent. */
function scripted(...answers: ModelCall[]) {
  const sent: Anthropic.MessageParam[][] = [];
  const call = async (_system: string, messages: Anthropic.MessageParam[]) => {
    sent.push(structuredClone(messages));
    const answer = answers.shift();
    if (!answer) throw new Error("No more scripted answers.");
    return answer;
  };
  return { call, sent };
}

test("a valid plan on the first try, with totals worked out in code", async () => {
  const model = scripted(saveCall({ city: "Rome", days: [ROME_DAY] }));
  const result = await buildItinerary({ city: "Rome", days: 1 }, model.call);
  assert.equal(result.attempts, 1);
  assert.equal(result.itinerary.days[0].totalCostEur, 18.5);
  assert.equal(result.itinerary.totalCostEur, 18.5);
});

test("a wrong shape gets one retry, and the model is told what was wrong", async () => {
  const wrong = {
    city: "Rome",
    days: [{ ...ROME_DAY, activities: [{ time: "noon", name: "Colosseum", estimatedCostEur: "about 18" }] }],
  };
  const model = scripted(saveCall(wrong), saveCall({ city: "Rome", days: [ROME_DAY] }));
  const result = await buildItinerary({ city: "Rome", days: 1 }, model.call);
  assert.equal(result.attempts, 2);
  const feedback = JSON.stringify(model.sent[1].at(-1));
  assert.match(feedback, /is_error/);
  assert.match(feedback, /estimatedCostEur/);
});

test("the wrong number of days is caught even when the shape is right", async () => {
  const oneDay = saveCall({ city: "Rome", days: [ROME_DAY] });
  const model = scripted(oneDay, oneDay);
  await assert.rejects(
    buildItinerary({ city: "Rome", days: 2 }, model.call),
    /asked for 2 days, but the plan has 1/,
  );
});

test("a plan written as text instead of a tool call gets a retry", async () => {
  const text: ModelCall = {
    response: { stop_reason: "end_turn", content: [{ type: "text", text: "Day 1: Colosseum..." }] },
    usage: NO_USAGE,
  };
  const model = scripted(text, saveCall({ city: "Rome", days: [ROME_DAY] }));
  const result = await buildItinerary({ city: "Rome", days: 1 }, model.call);
  assert.equal(result.attempts, 2);
  assert.match(JSON.stringify(model.sent[1].at(-1)), /did not call save_itinerary/);
});
