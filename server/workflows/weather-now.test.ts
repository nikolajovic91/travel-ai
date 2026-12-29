import type Anthropic from "@anthropic-ai/sdk";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ModelCall } from "../agent/provider.ts";
import { formatWeatherNow, mentionsWeather, readRoute, weatherNow } from "./weather-now.ts";

function route(input: unknown): Anthropic.ContentBlockParam[] {
  return [{ type: "tool_use", id: "r", name: "route_question", input }];
}

function modelReturns(content: Anthropic.ContentBlockParam[]) {
  return async (): Promise<ModelCall> => ({
    response: { content, stop_reason: "tool_use" } as ModelCall["response"],
    usage: { model: "fake", inputTokens: 1, outputTokens: 1, costUsd: 0 },
  });
}

test("weather_now with a city is routed to the workflow", () => {
  assert.deepEqual(readRoute(route({ intent: "weather_now", city: "Rome" })), {
    intent: "weather_now",
    city: "Rome",
  });
});

test("anything unexpected goes to the agent", () => {
  assert.deepEqual(readRoute([]), { intent: "other" });
  assert.deepEqual(readRoute([{ type: "text", text: "It is sunny." }]), { intent: "other" });
  assert.deepEqual(readRoute(route({ intent: "weather_now" })), { intent: "other" });
  assert.deepEqual(readRoute(route({ intent: "forecast", city: "Rome" })), { intent: "other" });
  assert.deepEqual(readRoute(route({ intent: "other", city: "Rome" })), { intent: "other" });
});

test("the answer is the tool's text in a template, numbers untouched", () => {
  assert.equal(
    formatWeatherNow("Rome, Italy: 11°C, wind 10.7 km/h."),
    "Right now in Rome, Italy: 11°C, wind 10.7 km/h.",
  );
});

test("code calls get_weather with the routed city", async () => {
  const calls: unknown[] = [];
  const result = await weatherNow(
    "Weather in Rome now?",
    modelReturns(route({ intent: "weather_now", city: "Rome" })),
    async (name, input) => {
      calls.push({ name, input });
      return { text: "Rome, Italy: 11°C, wind 10.7 km/h.", isError: false };
    },
  );
  assert.deepEqual(calls, [{ name: "get_weather", input: { city: "Rome" } }]);
  assert.ok(result.handled);
  assert.equal(result.answer, "Right now in Rome, Italy: 11°C, wind 10.7 km/h.");
});

test("a tool error hands the question to the agent", async () => {
  const result = await weatherNow(
    "Weather in Atlantis now?",
    modelReturns(route({ intent: "weather_now", city: "Atlantis" })),
    async () => ({ text: "City not found.", isError: true }),
  );
  assert.deepEqual(result.handled, false);
  assert.equal(!result.handled && result.reason, "tool error");
});

test("only messages about the weather go to the router", () => {
  for (const text of [
    "What's the weather in Rome right now?",
    "How cold is it in Oslo?",
    "How many degrees is it in Belgrade?",
    "Will it rain in Lisbon?",
    "Kakvo je vreme u Beogradu sada?",
  ]) {
    assert.ok(mentionsWeather(text), text);
  }
  for (const text of ["How much are 3 nights in Vienna?", "Book me a hotel in Rome.", "Hello!"]) {
    assert.ok(!mentionsWeather(text), text);
  }
});
