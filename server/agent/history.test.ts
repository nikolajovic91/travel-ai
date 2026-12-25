import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { cases } from "../evals/cases.ts";
import {
  compactHistory,
  estimateTokens,
  findCut,
  NO_SUMMARY,
  transcript,
  withSummary,
  type Summarize,
} from "./history.ts";

const user = (content: string): Anthropic.MessageParam => ({ role: "user", content });
const assistant = (content: string): Anthropic.MessageParam => ({ role: "assistant", content });
const toolCall: Anthropic.MessageParam = {
  role: "assistant",
  content: [{ type: "tool_use", id: "t1", name: "get_weather", input: { city: "Rome" } }],
};
const toolResult: Anthropic.MessageParam = {
  role: "user",
  content: [{ type: "tool_result", tool_use_id: "t1", content: "Rome: 14°C, sunny" }],
};

/** A summarizer that records what it got instead of calling a model. */
function recordingSummarizer() {
  const calls: { previous: string | null; messages: Anthropic.MessageParam[] }[] = [];
  const summarize: Summarize = async (previous, messages) => {
    calls.push({ previous, messages });
    return `summary of ${messages.length} messages`;
  };
  return { calls, summarize };
}

test("estimateTokens counts about 4 characters per token", () => {
  const short = estimateTokens([user("hi")]);
  const long = estimateTokens([user("x".repeat(4000))]);
  assert.ok(long - short >= 990 && long - short <= 1010);
});

test("findCut never separates a tool call from its result", () => {
  const messages = [user("q1"), assistant("a1"), user("q2"), toolCall, toolResult, assistant("a2"), user("q3"), assistant("a3")];
  // Keeping the last 3 would start at the tool result; the cut moves back to q2.
  assert.equal(findCut(messages, 3), 2);
});

test("findCut returns 0 when there is no user question to cut at", () => {
  assert.equal(findCut([user("q1"), toolCall, toolResult, assistant("a1")], 2), 0);
});

test("a short history is sent as it is, without a model call", async () => {
  const { calls, summarize } = recordingSummarizer();
  const all = [user("q1"), assistant("a1"), user("q2")];
  const result = await compactHistory(all, NO_SUMMARY, summarize);
  assert.deepEqual(result.messages, all);
  assert.equal(result.summarized, false);
  assert.equal(calls.length, 0);
});

test("a long history keeps the last messages and summarizes the rest", async () => {
  const { calls, summarize } = recordingSummarizer();
  const all = [user("q1"), assistant("a".repeat(400)), user("q2"), assistant("b".repeat(400)), user("q3")];
  const result = await compactHistory(all, NO_SUMMARY, summarize, { threshold: 100, keepLast: 2 });
  assert.equal(result.summarized, true);
  assert.equal(result.summarizedCount, 2);
  assert.deepEqual(result.messages, all.slice(2));
  assert.equal(result.summary, "summary of 2 messages");
  assert.deepEqual(calls[0].messages, all.slice(0, 2));
});

test("a stored summary hides the messages it covers and is merged into the next one", async () => {
  const { calls, summarize } = recordingSummarizer();
  const all = [user("q1"), assistant("a1"), user("q2"), assistant("b".repeat(400)), user("q3"), assistant("c".repeat(400)), user("q4")];
  const stored = { summary: "old summary", summarizedCount: 2 };

  const quiet = await compactHistory(all, stored, summarize, { threshold: 10_000, keepLast: 2 });
  assert.deepEqual(quiet.messages, all.slice(2));
  assert.equal(quiet.summary, "old summary");

  const merged = await compactHistory(all, stored, summarize, { threshold: 100, keepLast: 2 });
  assert.equal(calls[0].previous, "old summary");
  assert.equal(merged.summarizedCount, 4);
  assert.deepEqual(merged.messages, all.slice(4));
});

test("a summary covering more messages than exist is ignored", async () => {
  const { summarize } = recordingSummarizer();
  const all = [user("q1"), assistant("a1"), user("q2")];
  const result = await compactHistory(all, { summary: "stale", summarizedCount: 10 }, summarize);
  assert.deepEqual(result.messages, all);
  assert.equal(result.summary, null);
});

test("withSummary adds a section only when there is a summary", () => {
  assert.equal(withSummary("system", null), "system");
  assert.match(withSummary("system", "- 3 people"), /<conversation_summary>[\s\S]*- 3 people/);
});

test("transcript shows tool calls and results as text", () => {
  const text = transcript([user("Weather in Rome?"), toolCall, toolResult]);
  assert.match(text, /User: Weather in Rome\?/);
  assert.match(text, /Assistant called get_weather with \{"city":"Rome"\}/);
  assert.match(text, /Tool result: Rome: 14°C, sunny/);
});

test("the long-conversation eval case puts its facts in the summarized part", async () => {
  const testCase = cases.find((c) => c.name.startsWith("long conversation"));
  assert.ok(testCase?.history);
  const { calls, summarize } = recordingSummarizer();
  const result = await compactHistory([...testCase.history, user(testCase.question)], NO_SUMMARY, summarize);
  assert.equal(result.summarized, true);
  assert.match(JSON.stringify(calls[0].messages), /120€ per night/);
  assert.doesNotMatch(JSON.stringify(result.messages), /120€/);
});
