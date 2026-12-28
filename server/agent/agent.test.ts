import type Anthropic from "@anthropic-ai/sdk";
import assert from "node:assert/strict";
import { test } from "node:test";
import { runTools, type AgentEvent } from "./agent.ts";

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
