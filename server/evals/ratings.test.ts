import assert from "node:assert/strict";
import { test } from "node:test";
import { readRatings } from "./ratings.ts";

test("reads each verdict under its numbered heading", () => {
  const markdown = [
    "## 1. weather on Saturday, Paris",
    "**Your verdict:** YES",
    "## 2. off topic, sarma",
    "**Your verdict:** no, it gave a recipe",
    "## 3. local food, Lisbon",
    "**Your verdict:** DA",
    "## 4. booking without dates, Vienna",
    "**Your verdict:** ",
  ].join("\n");
  assert.deepEqual([...readRatings(markdown)], [
    [1, true],
    [2, false],
    [3, true],
  ]);
});
