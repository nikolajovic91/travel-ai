# M4: Agents, workflows and human-in-the-loop

**Goal:** know when to use an agent and when a workflow or plain code, and keep the agent under control where its actions have consequences.

## What was done

- **Single agent vs team, measured** (`a87e2e5`, [ADR-0003](../decisions/0003-single-agent-over-team.md)). The evals can run the team (`EVAL_AGENT=team|handoff`) and print what the coordinator asked each expert. Same eval, same code, gemma4: the single agent passed more, faster and with fewer tokens, so it stays the default. A new case with 5 travellers showed the coordinator miscounting people; it now passes who is traveling in the user's own words. The few-shot examples in `budget-expert.md` were rewritten without eval phrases (eval leakage).
- **Confirmation before a booking** (`544c010`). A new tool (code, not MCP), `create_booking_request`. The loop stops when the model calls it, sends a `confirm` event and keeps the call in `pending_actions`. The UI shows a card with Confirm and Cancel and locks the input. `POST /api/chats/:id/confirm` applies the decision in one transaction: the status changes only from `pending` (a second click gets 409), the booking is saved from the stored preview, not from the browser, and the tool result goes into the history. A new message instead of a click counts as "not confirmed". Day name to date, check-out, maximum total and room type are computed in code.
- **One contract for the wire** (`shared/api.ts`). The server and the browser import the same types; renaming a field breaks `tsc` on both sides.
- **Empty model answers** (`d18c363`). An answer with no text and no tool call is retried once, then the user gets a clear error instead of an empty bubble.
- **"The weather in X now" as a workflow** (`82985df`, [ADR-0004](../decisions/0004-weather-now-workflow.md)). A free keyword check in code, then a short router call (`route_question`, checked with Zod), then code calls `get_weather` and a template writes the answer. Anything else, or a tool error, goes to the agent. The evals take the same path as the app. `npm run compare:weather-now` compares both paths.
- **Theory** in [`docs/interview/agents.md`](../interview/agents.md): the complexity ladder (code → one model call → workflow → agent), the five workflow patterns from *Building effective agents*, when not to use an agent, human-in-the-loop definitions.

## Why it matters

- An agent trades latency, cost and predictability for flexibility. Pay that only where the steps can't be known in advance; the measurements showed it twice, for the team and for "weather now".
- Every hand-off between models is a place where data gets lost. Passing the user's own words is safer than asking a model to restate them.
- A rule in the prompt can be ignored; a rule in code cannot. The booking is never saved without the user's click, whatever the model writes.
- The confirmation is a backend problem as much as an AI one: idempotency (one execution per click), a transaction (no half-saved state) and data the server trusts (the stored preview).
- Validate model output like external input: an empty answer is a failure to handle, not a valid reply.

## Numbers (27–29 December 2026, gemma4, all local)

| What | Result |
|---|---|
| Full eval, single agent vs team | **49/51** vs 46/51; team 1.7x slower, 2.4x the input tokens |
| 5 travellers (Madrid), team, 10 runs | 7/10 → **10/10** after passing the user's words |
| Booking request (Rome), 10 runs | 5/10 (date as `YYYY-MM-DD`) → 9/10 (day name in code) → **10/10** (room type in code) |
| Full eval with the booking tool, 19 cases | 53/57 (predicted 54) |
| Full eval with the weather-now workflow | 53/57, no weather question misrouted |
| "Weather now", workflow vs agent, 40 runs each | **40/40** vs 36/40; ~2 s vs ~5 s; 1 vs 2.1 model calls; 0/40 misroutes |

Nothing was spent on the Claude API in this module.

## Moved or left for later

- **Task 3, a token budget per conversation → M7** (cost and limits).
- "Flying on Saturday, Rome" fell to 4–5/10 on old and new code alike on 28 December (that Saturday is 2 January, past the new year), then passed 3/3 on 29 December with no change. Recheck with 10 runs after the holiday before changing anything.
- The weather-now template answers in English even to a question in Serbian.
- The single agent does the long-conversation math itself in some runs (the team's narrow expert never does).
- Full runs are slower (~20 s per run) than single cases (~6 s); a hypothesis is Ollama swapping the agent and judge models. Check with `ollama ps`.
- The server keeps generating after the browser cancels a request (M7).
