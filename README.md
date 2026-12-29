# AI Travel Assistant

A chat assistant that helps plan trips: weather at the destination, forecasts, typical climate for a month, and trip budgets. It uses a hand-written agent loop with tools exposed over MCP. By default it runs on a small local model through Ollama, so it runs on a laptop with a 4 GB GPU.

I built it to learn agent engineering in practice: tool design, agent loops, multi-agent setups, and evals.

## What it does

- **Chat UI** (React + Vite) that streams answers and shows each tool call as it runs, plus how long the answer took.
- **Agent loop** ([server/agent/agent.ts](server/agent/agent.ts)): the model calls tools until it can answer, capped at 5 steps. Tools the model asks for in one response run in parallel. An empty answer (no text, no tool call) is asked for once more; a second empty one ends the turn with an error, so nothing empty is saved to the history.
- **Model provider** ([server/agent/provider.ts](server/agent/provider.ts)): Ollama by default, the Claude API only when asked for (`AGENT_PROVIDER=claude`), or a scripted fake model. Every call logs its tokens and cost.
- **MCP tool server** ([server/mcp/travel-server.ts](server/mcp/travel-server.ts)) with five tools, using the free [Open-Meteo](https://open-meteo.com/) API:

  | Tool | What it returns |
  |---|---|
  | `get_weather` | Current temperature and wind |
  | `get_forecast` | Daily forecast, up to 16 days |
  | `get_climate` | Average weather for a month, from the last 5 years |
  | `get_trip_weather` | Weather for a trip period; picks forecast or climate itself |
  | `estimate_budget` | Sums trip costs and compares them with a budget |

  Every Open-Meteo call ([open-meteo.ts](server/mcp/shared/open-meteo.ts)) has a 5 s timeout and up to 3 attempts with exponential backoff and jitter. Only network errors, timeouts, 429 and 5xx are retried. When every attempt fails, the tool tells the model the data is unavailable and not to guess numbers.

- **Prompts in files** ([server/prompts/](server/prompts/)): one Markdown file per prompt (agent, team, experts, eval judge, history summary), with a version at the top and `{{calendar}}` filled in at run time. The eval prints which prompt versions it ran, plus a short hash that changes on any edit. Bump the version whenever the text changes. `npm run dev` does not reload on prompt edits: restart it.
- **Itinerary as JSON** (`POST /api/itinerary`, [server/itinerary/](server/itinerary/)): a day-by-day plan for a city and 1–5 days. Not the chat agent: one model call that must "call" a `save_itinerary` tool whose schema comes from the Zod schema (`z.toJSONSchema`), so the model's answer arrives as an object. The same Zod schema checks it, plus the number of days; on a problem the model gets the error and one retry, then the API returns 502. Totals are added up in code. Activities and prices are the model's estimates, not facts.
- **Trip plan page** (`/itinerary`, "Plan a trip" in the sidebar): a form for city, days and interests, and the plan as one card per day with costs and totals. The UI imports the `Itinerary` type from the server's schema, so a renamed field breaks the build instead of the page. A request takes about 45 s on the local model, so the page counts the seconds and cancels the request (`AbortController`) when you leave it.
- **Long conversations are summarized** ([server/agent/history.ts](server/agent/history.ts)): when the history sent to the model goes over about 1,500 tokens (estimated from its length, about 4 characters per token), its older part is summarized by the model and only the last messages are sent as they are. The cut is always before a user question, so a tool call is never separated from its result. The summary is stored with the chat (`summary`, `summarized_count`) and made again only when enough new messages pile up behind it; all messages stay in the database. The summary goes into the system prompt, worded as facts the user already gave. See [ADR-0002](docs/decisions/0002-history-summaries.md).
- **Three agent modes** (`AGENT_MODE`): a single agent (default); `team`, where a coordinator asks a weather expert and a budget expert and merges their answers; and `handoff`, where the experts answer the user directly. The single agent stays the default because it measured better: see [ADR-0003](docs/decisions/0003-single-agent-over-team.md).
- **Booking requests with confirmation** ([server/booking/](server/booking/)): `create_booking_request` is our own tool, not an MCP tool, because it writes to our database. The model proposes, code checks, the user approves:
  1. Code checks the model's input and fills in what the model should not work out: a day name like "saturday" becomes the coming date, check-out and the price limit for the whole stay are computed, and the room type follows from the number of guests unless the user asked for one. Invalid input goes back to the model as an error; the user never sees a request that could not be saved.
  2. The agent loop does not run the tool. It sends a `confirm` event and ends the turn; the call waits in `pending_actions`, and the UI shows a card with Confirm and Cancel and locks the input.
  3. `POST /api/chats/:id/confirm` takes only the tool call id and yes or no. In one transaction it marks the action resolved (only if it is still pending, so a double click books once and gets 409), saves the booking from what the user was shown, never from the request body, and adds the tool result to the history. Then the agent tells the user what happened.
  4. A new message instead of a click counts as "not confirmed": the UI prevents it, the server handles it anyway.
- **One contract for the wire** ([shared/api.ts](shared/api.ts)): the shapes the server sends and the browser reads (stream events, chats, booking preview) are defined once and imported by both sides, so a renamed field breaks the build on both.
- **Light and dark theme**, dark by default, toggle in the sidebar.
- **Chat history** stored in SQLite (Drizzle), tool calls included.
- **Cost per conversation**: every model call's tokens and cost go into the `model_calls` table, one row per call, and the chat header shows the conversation's total. The agent loop reports usage as an event, so each call belongs to its own request even when several users chat at once. Each call is saved as soon as it is made, so a request that fails halfway still counts what it used; its messages are saved only after a full successful turn.
- **Evals**: 12 test questions, each run several times, checked by code and by an LLM judge.

## Architecture

```mermaid
flowchart LR
    UI["React chat UI<br/>(Vite)"] -- "POST /api/chat<br/>NDJSON stream" --> API["Express API<br/>server/index.ts"]
    API --> Agent["Agent loop<br/>agent.ts"]
    API <--> DB[("SQLite<br/>chat history")]
    Agent --> Provider["provider.ts"]
    Provider --> Ollama["Ollama<br/>(default, local)"]
    Provider -.-> Claude["Claude API<br/>(opt-in)"]
    Agent -- "MCP over stdio" --> MCP["MCP tool server<br/>5 tools"]
    MCP --> OM["Open-Meteo API"]
```

One request: the UI sends the conversation, the API loads the saved history and runs the agent loop. The loop calls the model through `provider.ts`; when the model asks for a tool, the loop calls the MCP tool server, which does the math or calls Open-Meteo, and sends the result back to the model. Text and tool events stream to the UI as they happen, and the new messages are saved.

## Design decisions

**Deterministic work goes in code, not in the model.** Small models are unreliable at arithmetic and date math. So:
- `estimate_budget` does the sums; the model only passes the prices.
- `get_trip_weather` decides between a real forecast and monthly climate from the dates.
- A booking request takes the check-in as the user said it ("saturday") and the room type is picked from the number of guests. With a required `YYYY-MM-DD` date the local model asked the user for the date in half the runs.
- For "from Saturday to Tuesday" the model sends the weekday names (`startDay`, `endDay`), and for "for 5 days" or "4 nights" it sends the number (`days`, `nights`). [trip-dates.ts](server/mcp/tools/trip-dates.ts) works out the dates. Before this, the local model got the dates wrong in 3 out of 3 eval runs. "This weekend" is `startDay: "weekend"`, and a start with no end and no length is a single day ("on Saturday").

**Tools are described for the model.** Tool descriptions say when to use the tool and what it cannot do, and error messages tell the model what to send instead.

**Evals check outcomes, not implementation.** The weekday case checks which dates the forecast actually covered, so it still passes if the model sends dates instead of day names.

**A workflow where the steps never change.** "What's the weather in Rome right now?" does not go to the agent: a short router call says where the question goes, code calls `get_weather`, and a template writes the answer. Only messages with a weather word pay for the router, and anything else, or a tool error, goes to the agent. In 40 runs it was right 40/40 against the agent's 36/40, in about 2 s instead of 5 s, with one model call instead of two ([ADR-0004](docs/decisions/0004-weather-now-workflow.md)). Compare with `npm run compare:weather-now`; turn it off with `WEATHER_WORKFLOW=off`.

Each decision with its trade-offs is recorded in [docs/decisions/](docs/decisions/), starting with [why the agent loop is our own](docs/decisions/0001-own-agent-loop.md).

## Running it

Requirements: Node 22+ and [Ollama](https://ollama.com/) with a small model (`ollama pull gemma4`).

```bash
npm install
cp .env.example .env    # set OLLAMA_MODEL
npm run db:push         # create the SQLite database in data/
npm run dev             # web on http://localhost:5173, API on :3001
```

Settings (`.env`):

| Variable | Default | Meaning |
|---|---|---|
| `OLLAMA_MODEL` | `gemma4` | Local model for the agent and the eval judge. `qwen3:8b` is a weaker second model for checking prompt and tool description changes |
| `OLLAMA_URL` | `http://localhost:11434` | Ollama address |
| `AGENT_PROVIDER` | `ollama` | `claude` runs the agent on the Claude API; `fake` runs a scripted model, for testing without an LLM |
| `ANTHROPIC_API_KEY` | not set | Claude credentials (or sign in with `ant auth login`). Only makes Claude available; it does not turn it on |
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` | Claude model when `AGENT_PROVIDER=claude` |
| `AGENT_MODE` | single agent | `team` or `handoff` |
| `SUMMARY_THRESHOLD_TOKENS` | `1500` | Estimated history size that triggers a summary; a large number turns summaries off |
| `PORT` | `3001` | API port |

## Tests and evals

```bash
npm test                                  # unit tests, milliseconds, no LLM
npm run eval                              # all eval cases, 3 runs each
EVAL_RUNS=5 EVAL_FILTER=budget npm run eval   # 5 runs, only cases whose name contains "budget"
OPEN_METEO_DOWN=1 npm run eval            # weather API simulated as down: only the outage cases
EVAL_AGENT=team npm run eval              # same cases on the team (or handoff); failures also show what the coordinator asked
AGENT_PROVIDER=claude npm run eval        # same evals with the agent on Claude Haiku 5.5 (costs money)
AGENT_PROVIDER=claude ANTHROPIC_MODEL=claude-sonnet-5-5 npm run eval
```

The eval ends with the time per run, the agent's tokens and cost, and the prompt versions it used. For a failed run it also prints what each tool returned. Run one eval at a time: two evals share the local GPU and the numbers stop being comparable. The LLM judge always runs on Ollama and is not counted.

Eval cases are in [server/evals/cases.ts](server/evals/cases.ts). Each case can check which tool was called, its arguments, the dates a forecast covered, that no tool was called, text the answer must not contain (e.g. a made-up temperature), and a criterion for the LLM judge ([judge.ts](server/evals/judge.ts)).

Each case runs several times because the model does not answer the same way every time. A full run takes 5–6 minutes on local Ollama (about 9 s per run) and about 2 minutes on Claude Haiku 5.5.

**Error analysis and judge calibration.** `npm run error-analysis` runs varied new questions through the same path as the app and writes every answer, with its tool calls, to `docs/error-analysis/` for a person to note what is wrong; the notes become categories, and the most common one becomes an eval. `npm run judge-calibration` collects answers for every case with a judge criterion; after you write YES or NO under each, `npm run judge-calibration -- compare` shows the agreement with the judge, false passes and false fails.

Token counts from Ollama are not comparable with Claude's: Ollama seems to count only the part of the prompt it has not cached, so it reports a few hundred input tokens where Claude reports about 3,600 for the same request. Use Claude's numbers for cost estimates.

### Results

| Date | Model | Change | Result |
|---|---|---|---|
| 2026-12-16 | gemma4 | Whole app switched to English | 30/33; "weather Saturday to Tuesday" 0/3 |
| 2026-12-16 | gemma4 | Weekday names resolved in code (`startDay`, `endDay`) | "weather Saturday to Tuesday" 3/3 |
| 2026-12-16 | gemma4 | New case "weather Saturday for 5 days" | 0/3: the model guessed the end day |
| 2026-12-16 | gemma4 | Trip length resolved in code (`days`, `nights`) | 4 weather cases, 1 run each: all pass |
| 2026-12-16 | gemma4 | **Baseline**, full run | **35/36 (97%)**; "weather Saturday to Tuesday" 2/3 |
| 2026-12-16 | gemma4 | Prompt rule: weekday names mean the coming days, never ask for the year | Saturday cases, 10 runs each: 10/10 and 9/10 (the one failure was the weather API, not the model) |
| 2026-12-17 | Claude Haiku 5.5 | First run on Claude, same prompt | 33/36 (92%); "off topic, sarma" 0/3: Haiku gives the recipe. 112 s total, $0.028 |
| 2026-12-17 | Haiku 5.5 and gemma4 | Scope rule in the prompt: travel only, food as part of a trip is in, recipes are out | sarma and Lisbon, 5 runs each: 5/5 on both models |
| 2026-12-17 | qwen3:8b (Ollama) | Same prompt and cases as gemma4, to compare local models | 31/36 (86%), 32.5 s per run (gemma4: 35/36, about 9 s). "budget, Vienna" 1/3: multiplies the hotel price itself instead of calling the budget tool. "Saturday to Tuesday" 0/3: calls get_forecast for 5 days and labels Friday Dec 18 as Saturday. Stays on gemma4. |
| 2026-12-23 | gemma4 | New cases from the M1 measurement: "weather on Saturday, Paris" and "rain this weekend, Lisbon" | 10 runs each: 7/10 and 4/10; the model asks for details it already has |
| 2026-12-23 | gemma4 | Tool error messages say "call again with days: 1" instead of "ask the user" | Paris 10/10, Lisbon 6/10 |
| 2026-12-24 | gemma4 | `startDay: "weekend"`: the tool works out Saturday and Sunday | Lisbon 10/10 three times. Paris swung 9/10 and 0/10 on the same code: the model did not retry after the error. Two evals at once on the local GPU gave misleading numbers, so evals run one at a time |
| 2026-12-24 | gemma4 | A start with no end or length means a single day, worked out in code instead of an error | Paris 10/10; full run **42/42 (100%)** |
| 2026-12-24 | gemma4 | New case "flying on Saturday, Rome" (a start with no length, the trip is probably longer) | 5/10: no tool call, asks "what date is this Saturday?" |
| 2026-12-24 | gemma4 | Prompt rule names single days ("on Friday") instead of "weekdays", which usually means Monday to Friday | Rome 9/10; full run **44/45 (98%)** |
| 2026-12-25 | gemma4 | Agent prompt v2: same wording split into XML sections (`<role>`, `<scope>`, `<calendar>`, `<rules>`) | 44/45 (98%), the same as v1; Rome 2/3 in both. No gain on the small model; kept for readability |
| 2026-12-25 | gemma4 | Tried v3: a weather rule "call the tool right away, don't ask how long they stay" | Rome 9/10, the same as before. Reverted to v2: a rule that does not help only makes the prompt longer |
| 2026-12-25 | gemma4 | `POST /api/itinerary` (structured output through a tool), `npm run eval:itinerary`: 8 requests x 3 | **24/24 valid on the first try**, the retry was never needed. Slow: 45 s per request |
| 2026-12-25 | gemma4 | History summaries; new case "long conversation, Lisbon hotel cost": the facts (3 people, 4 nights, 120€) are only in the summarized part | 1/10: the summary kept every fact, but the agent asked to confirm them |
| 2026-12-25 | gemma4 | Control: the same case without summarizing (`SUMMARY_THRESHOLD_TOKENS=100000`) | 9/10, so the problem was how the summary is given, not the model |
| 2026-12-25 | gemma4 | Summary worded as "facts the user already gave... use them directly" instead of "summarized" | 4/10: stopped asking, but 4 of 6 failures multiplied 4 × 120€ itself instead of calling the tool |
| 2026-12-25 | gemma4 | "...do not ask for them again, and pass them to tools like any other user input" | **7/10** (control 9/10). Stopped here to avoid tuning the wording to one case |
| 2026-12-25 | Claude Haiku 5.5 | End of M2: full eval, 16 cases x 3 | **48/48 (100%)**, 4.2 s per run, $0.041 |
| 2026-12-25 | Claude Haiku 5.5 | "long conversation, Lisbon hotel cost" x 10 | **10/10** (gemma4 7/10): the summary costs accuracy only on the small model |
| 2026-12-25 | Claude Haiku 5.5 | `npm run eval:itinerary`, 8 requests x 3 | 24/24 valid, 22 on the first try and 2 after the retry. 3.0 s per request (gemma4 45 s) |
| 2026-12-27 | qwen3:8b | `get_forecast` description says when not to use it (named days, dates, trip length) and to use `get_trip_weather` instead | "Saturday to Tuesday" **0/3 → 3/3**: before, it called `get_forecast` for 5 days from today and included Friday |
| 2026-12-27 | gemma4 | Same change, full eval | 44/48; failures only in cases that already varied (Lisbon weekend, Rome, long conversation), none involved `get_forecast`. 19.9 s per run instead of about 9 s, cause unknown |
| 2026-12-27 | gemma4 | Timeout and retry for Open-Meteo; new outage cases run with `OPEN_METEO_DOWN=1` (Paris now, Rome Saturday to Tuesday) | **6/6**: the agent calls the tool, says the data is unavailable and invents no temperature (predicted 4/6) |
| 2026-12-27 | gemma4 | Tools from one response run in parallel (`Promise.all`) | gemma4 asks for both cities in one response ("Vienna or Budapest in March?"). Two `get_climate` calls, median of 5: 171 ms one after the other, 87 ms in parallel. About 1% of a 9 s model step: it only matters for slow tools or many at once |
| 2026-12-27 | gemma4, team | Team evals (`EVAL_AGENT=team`); new case "budget, Madrid, me my parents and my two sisters" (5 people); budget cases, 3 runs | 13/15; Madrid 1/3: `people` 4 and 3. The two cases that are near copies of the budget expert's few-shot examples pass 3/3 |
| 2026-12-27 | gemma4, team | Budget expert few-shot v2: varied examples (2, 3, 4 and 6 people), none an eval phrase | 13/15; Prague and Athens still 3/3 without the leaked examples. Madrid 10 runs: 7/10, every failure from the coordinator writing "3 people" to the expert |
| 2026-12-27 | gemma4, single | Same Madrid case, 10 runs | **10/10**, with no few-shot examples at all |
| 2026-12-27 | gemma4, team | Coordinator passes who is traveling in the user's words instead of counting | Madrid **10/10**. Full eval **46/51 (90%)**, 34.9 s per run; "local food, Lisbon" 0/3 (no expert covers it) |
| 2026-12-27 | gemma4, single | Full eval on the same code | **49/51 (96%)**, 20.6 s per run, 2.4x fewer input tokens than the team; "long conversation" 1/3 (team 3/3). Single agent stays the default ([ADR-0003](docs/decisions/0003-single-agent-over-team.md)) |
| 2026-12-28 | gemma4 | New `create_booking_request` tool with `checkIn` as `YYYY-MM-DD`; new case "booking request, Rome", 10 runs | **5/10**: every failure asked the user for the date of "Saturday" instead of calling the tool |
| 2026-12-28 | gemma4 | `checkIn` takes the day name ("saturday"), code turns it into the date | **9/10** (predicted 9/10); the one failure asked for the room type |
| 2026-12-28 | gemma4 | Room type picked in code from the number of guests unless the user asks for one | **10/10** |
| 2026-12-28 | gemma4 | Full eval with the booking tool, 19 cases | **53/57 (93%)** (predicted 54/57), 22.4 s per run; both booking cases 3/3, "long conversation" 3/3; "flying on Saturday, Rome" 0/3 |
| 2026-12-28 | gemma4 | "flying on Saturday, Rome", 10 runs, the code before the booking tool vs with it | **5/10 vs 4/10**: the booking tool is not the cause. The same code passed 9/10 on 24 Dec; this Saturday is 2 Jan, past the new year, and the model asks for "the full date" |
| 2026-12-29 | gemma4 | "Weather in X now" as a workflow (router → `get_weather` → template) vs the agent, 4 questions × 10 runs (`npm run compare:weather-now`) | Workflow **40/40**, ~2 s median, 1 model call; agent 36/40, ~5 s, 2.1 calls (predicted 18/20 each, 2x faster). Router sent **0/40** other questions to the workflow ([ADR-0004](docs/decisions/0004-weather-now-workflow.md)) |
| 2026-12-29 | gemma4 | Full eval with the weather-now workflow in front of the agent, 19 cases | **53/57 (93%)**, same as before, 14.0 s per run; no weather question was sent to the workflow by mistake. Failures: "weather on Saturday, Paris" 1/3 (the model returned `<\|tool_response>`), "long conversation" 0/3 (no tool call). "Flying on Saturday, Rome" 3/3 with no change to its code |
| 2026-12-29 | gemma4 | Error analysis: 34 new questions, one run each, every answer read and noted (`npm run error-analysis`) | **7/34** with a problem (predicted 6); most common: the agent asks the user instead of using what it has. Two new eval cases: "compare two cities" **1/5** (baseline before a fix), "budget for a week" 5/5 ([categories](docs/error-analysis/01-categories.md)) |
| 2026-12-29 | gemma4 judge | Judge calibration: 24 answers rated YES/NO by hand and by the judge (`npm run judge-calibration`) | **23/24 agree (96%)** (predicted 21/24), 0 false pass, 1 false fail; only 3 answers were bad, so next time add more failing examples |

### Itinerary eval

```bash
npm run eval:itinerary                    # 8 requests (1–5 days) x 3 runs, about 18 min on Ollama
```

[run-itinerary-evals.ts](server/evals/run-itinerary-evals.ts) counts plans that were valid on the first try, valid after the retry, or failed. It checks only the shape and the number of days, not whether the plan is good.

### Cost and speed per question

```bash
npm run measure                           # 6 questions x 5 runs on Ollama, averages per question type
AGENT_PROVIDER=claude npm run measure     # same on Claude Haiku 5.5 (about $0.03 for the whole run)
```

[measure-usage.ts](server/agent/measure-usage.ts) runs two questions of each type (weather, budget, both together), skips one warm-up run, and prints model calls, tool calls, tokens, seconds and cost, plus the start of every answer so the numbers can be checked against what the model said. Each run saves a report to [docs/measurements/](docs/measurements/README.md).

Averages per question, 22 December 2026:

| Type | gemma4 (local) | Claude Haiku 5.5 |
|---|---|---|
| Weather | 9.0 s | 2.3 s, $0.0009 |
| Budget | 9.3 s | 2.4 s, $0.0009 |
| Weather and budget for two cities | 25.6 s | 4.4 s, $0.0012 |
| Asked for details it already had | 5 of 30 runs | 0 of 30 runs |

- On Claude, one question costs about a tenth of a cent, roughly $1 per 1,000 questions.
- About 83% of that is input: the system prompt and tool definitions (about 3,700 tokens) are sent again on every model call. Prompt caching on that fixed part is the first saving to try.
- The model asks for several tools in one response, so a question that needs four tools still takes only two model calls.

## Project layout

```
src/                 React UI: chat and trip plan page
server/index.ts      Express API, streams events as NDJSON
server/agent/        agent loop, model adapters (Ollama, fake), team modes, history summaries
server/mcp/          MCP tool server and tools
server/db/           SQLite schema, chat storage, pending actions and booking requests
server/booking/      create_booking_request: input schema, checks and dates in code
shared/api.ts        types the server sends and the browser reads
server/evals/        eval cases, runner, LLM judge, error analysis, judge calibration
server/prompts/      system prompts as versioned Markdown files, and their loader
server/itinerary/    POST /api/itinerary: Zod schema, model call with one retry
server/workflows/    "weather in X now": router, get_weather, template; agent vs workflow comparison
docs/decisions/      architecture decision records (ADRs)
docs/modules/        what each learning module changed and why
docs/measurements/   cost and speed reports from npm run measure
docs/error-analysis/ answers with notes, categories, judge calibration
docs/interview/      interview notes, one file per topic
docs/how-our-agent-works.md   half-page explanation for a non-technical client
```
