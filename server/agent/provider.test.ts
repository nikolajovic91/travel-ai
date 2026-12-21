import assert from "node:assert/strict";
import { test } from "node:test";
import { usageOf } from "./provider.ts";

test("prices input and output tokens separately, per million", () => {
  // Haiku 5.5: $0.10 in, $0.50 out per million tokens.
  const usage = usageOf("claude-haiku-5-5", {
    input_tokens: 3515,
    output_tokens: 129,
  });
  assert.equal(usage.inputTokens, 3515);
  assert.equal(usage.outputTokens, 129);
  assert.ok(Math.abs(usage.costUsd - 0.0004160) < 1e-9);
});

test("output tokens cost more than input tokens", () => {
  const input = usageOf("claude-haiku-5-5", { input_tokens: 1000, output_tokens: 0 });
  const output = usageOf("claude-haiku-5-5", { input_tokens: 0, output_tokens: 1000 });
  assert.ok(output.costUsd > input.costUsd);
});

test("a model without a price, like a local one, costs nothing", () => {
  const usage = usageOf("gemma4", { input_tokens: 500, output_tokens: 200 });
  assert.equal(usage.costUsd, 0);
  assert.equal(usage.inputTokens, 500);
});
