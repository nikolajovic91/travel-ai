# M3: Tool design and MCP

**Goal:** tools the model uses correctly, that survive a failing API, and an understanding of MCP as it is used at a client.

## What was done

- **Tool descriptions that say when not to use a tool** (`d9bf66f`). `get_forecast` and `get_trip_weather` overlapped: both said "trip planning". For "Saturday to Tuesday" qwen3 called `get_forecast` for 5 days from today and included Friday, a day outside the trip. The description now names the cases that belong to `get_trip_weather` (named days, dates, trip length). Its examples are deliberately not the eval phrases.
- **Timeout and retry for Open-Meteo** (`148ac86`). `fetchJson` has a 5 s timeout per attempt and up to 3 attempts with exponential backoff (0.5 s, 1 s) and jitter. Only transient errors are retried: network errors, timeouts, 429 and 5xx. When every attempt fails, the tool returns an error written for the model: the data is unavailable, tell the user, do not guess numbers. `fetch` and `sleep` are passed in, so the 6 unit tests need no network and no waiting.
- **Outage eval.** `OPEN_METEO_DOWN=1 npm run eval` makes every weather call fail and runs only the outage cases. They check that the agent calls the tool, that the answer contains no temperature (a regex, in code) and that it says the data is unavailable (the judge).
- **Parallel tool calls** (`75695b3`). Tools the model asks for in one response run with `Promise.all`; the order of results stays matched to the `tool_use` ids, and one failing tool does not stop the others.
- **Theory with project examples** in [`docs/interview/tools-mcp.md`](../interview/tools-mcp.md): what makes a good tool, `is_error`, MCP host, client, server and transport (stdio vs Streamable HTTP), tools, resources and prompts, and why MCP instead of a direct integration.

## Why it matters

- A tool description is a prompt. Saying when *not* to use a tool, and what to use instead, separates overlapping tools better than a better "when to use" sentence.
- With an outage, the risk is not the crash but the model filling the gap with a plausible made-up number. The error message tells the model what to do, and the eval checks in code that no number appears.
- Errors go back to the model as results with `is_error`, not as exceptions: the model can retry with other arguments or tell the user. An exception would fail the whole request.
- Measure before optimizing: parallel calls halved the tool time, but the model step is about 100 times longer, so users gain about 1%.
- MCP is a standard: the same travel server would work in Claude Desktop without changing the tools, only its config.

## Numbers (27 December 2026)

| What | Result |
|---|---|
| "Saturday to Tuesday", qwen3:8b, before and after the description change | 0/3 → **3/3** |
| Full eval, gemma4, after the change | 44/48; failures only in cases that already varied, none involved `get_forecast` |
| Weather API down, gemma4, 2 cases x 3 | **6/6** (predicted 4/6) |
| Two `get_climate` calls, median of 5 | 171 ms one after the other, **87 ms** in parallel |

All runs were local; nothing was spent on the Claude API.

## Moved or left for later

- **Few-shot examples in `budget-expert.md` → M4 task 1.** Two of three examples answer "3 people", but that prompt is used only by the team, which the evals don't run yet. Two eval questions are also near copies of the examples (eval leakage). Order in M4: run the evals on the team, add cases with 1 and 5 travellers that are not copies, measure, change the examples, measure again.
- The UI marks a finished tool by its name; with two parallel calls to the same tool, an error mark can land on the wrong city.
- The frontend has its own copy of the agent event type (`src/api/chat.ts`), so a change on the server is not caught by `tsc` (M4b).
- A full gemma4 run took 19.9 s per run instead of about 9 s; cause unknown.
- Worst case with retries is about 17 s of waiting. A shorter total deadline or a circuit breaker belongs to M7.
- Optional tasks not done: MCP over Streamable HTTP with a token, using the server from Claude Desktop, a `convert_currency` tool.
