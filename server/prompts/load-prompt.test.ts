import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fillPlaceholders, parsePrompt } from "./load-prompt.ts";

test("reads the version and the text without the final newline", () => {
  const prompt = parsePrompt("demo", "---\nversion: 3\n---\nHello.\nBye.\n");
  assert.equal(prompt.version, 3);
  assert.equal(prompt.body, "Hello.\nBye.");
  assert.match(prompt.hash, /^[0-9a-f]{7}$/);
});

test("any edit changes the hash, even without a new version", () => {
  const a = parsePrompt("demo", "---\nversion: 1\n---\nHello.\n");
  const b = parsePrompt("demo", "---\nversion: 1\n---\nHello!\n");
  assert.notEqual(a.hash, b.hash);
});

test("a file without the version header is an error", () => {
  assert.throws(() => parsePrompt("demo", "Hello.\n"), /version/);
});

test("placeholders are filled, and a missing value is an error", () => {
  assert.equal(fillPlaceholders("demo", "Today: {{calendar}}.", { calendar: "Friday" }), "Today: Friday.");
  assert.throws(() => fillPlaceholders("demo", "Today: {{calendar}}.", {}), /\{\{calendar\}\}/);
});

test("every prompt file has a valid header", () => {
  const dir = new URL("./", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
  assert.ok(files.length >= 6);
  for (const file of files) {
    assert.doesNotThrow(() => parsePrompt(file, readFileSync(new URL(file, dir), "utf8")), file);
  }
});
