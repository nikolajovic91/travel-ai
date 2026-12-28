import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchJson,
  HttpStatusError,
  isRetryable,
  UNAVAILABLE_MESSAGE,
} from "./open-meteo.ts";

const url = new URL("https://example.test/forecast");

/** A fake fetch that answers from a list, one entry per call. */
function scripted(answers: (number | Error)[]) {
  let calls = 0;
  const fetch = async () => {
    const answer = answers[calls++];
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify({ ok: true }), { status: answer });
  };
  return { fetch, calls: () => calls };
}

/** Records the waits instead of waiting. */
function fakeSleep() {
  const waits: number[] = [];
  return { sleep: async (ms: number) => void waits.push(ms), waits };
}

test("a 503 followed by a 200 returns the body after one retry", async () => {
  const api = scripted([503, 200]);
  const { sleep, waits } = fakeSleep();
  const body = await fetchJson(url, { fetch: api.fetch, sleep, random: () => 0 });
  assert.deepEqual(body, { ok: true });
  assert.equal(api.calls(), 2);
  assert.deepEqual(waits, [500]);
});

test("a 400 is not retried and keeps its status message", async () => {
  const api = scripted([400, 200]);
  const { sleep } = fakeSleep();
  await assert.rejects(fetchJson(url, { fetch: api.fetch, sleep }), {
    message: "Open-Meteo returned status 400.",
  });
  assert.equal(api.calls(), 1);
});

test("three network errors give up with the message for the model", async () => {
  const api = scripted([1, 2, 3].map(() => new TypeError("fetch failed")));
  const { sleep, waits } = fakeSleep();
  await assert.rejects(fetchJson(url, { fetch: api.fetch, sleep, random: () => 0 }), {
    message: UNAVAILABLE_MESSAGE,
  });
  assert.equal(api.calls(), 3);
  assert.deepEqual(waits, [500, 1000], "exponential backoff");
});

test("jitter adds up to half of the delay", async () => {
  const api = scripted([500, 500, 200]);
  const { sleep, waits } = fakeSleep();
  await fetchJson(url, { fetch: api.fetch, sleep, random: () => 1 });
  assert.deepEqual(waits, [750, 1500]);
});

test("a request that hangs is cut by the timeout and retried", async () => {
  let calls = 0;
  // Never answers; rejects only when the timeout signal fires.
  const hanging = (_: URL, { signal }: { signal: AbortSignal }) => {
    calls++;
    return new Promise<Response>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    );
  };
  const { sleep } = fakeSleep();
  await assert.rejects(
    fetchJson(url, { fetch: hanging, sleep, timeoutMs: 10, attempts: 2 }),
    { message: UNAVAILABLE_MESSAGE },
  );
  assert.equal(calls, 2);
});

test("isRetryable: 429 and 5xx yes, other 4xx and bugs no", () => {
  assert.equal(isRetryable(new HttpStatusError(429)), true);
  assert.equal(isRetryable(new HttpStatusError(502)), true);
  assert.equal(isRetryable(new HttpStatusError(404)), false);
  assert.equal(isRetryable(new SyntaxError("Unexpected token")), false);
  assert.equal(isRetryable("not an error"), false);
});
