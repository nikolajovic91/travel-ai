# ADR-0003: Keep the single agent as the default, not the team

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

The app has three agent modes (`AGENT_MODE`): a single agent with all five tools (default), a `team` where a coordinator asks a weather expert and a budget expert and merges their answers, and `handoff`, where the experts answer the user directly. Until now only the single agent was evaluated, so the choice was not based on data.

The evals can now run the team (`EVAL_AGENT=team`). They record the experts' MCP tool calls and, for a failed run, what the coordinator asked each expert. Both agents ran the full eval (17 cases x 3) on the same code, on gemma4 through Ollama, one after the other.

## Decision

The app keeps the single agent as the default. The team stays in the code as a measured experiment.

| | Single agent | Team (coordinator) |
|---|---|---|
| Pass rate | **49/51 (96%)** | 46/51 (90%) |
| Time per run | **20.6 s** | 34.9 s (1.7x) |
| Input tokens, full eval | **14,359** | 34,240 (2.4x) |
| Output tokens, full eval | **5,934** | 8,250 |
| "Local food, Lisbon" | **3/3** | 0/3 |
| "Long conversation, Lisbon hotel cost" | 1/3 | **3/3** |

## Consequences

- Fewer model calls per question: faster answers and fewer tokens, which on the Claude API means a smaller bill.
- The single agent answers questions no tool covers (local food) from its own knowledge. The team can only do what its experts cover: with no food expert, the coordinator asked for dates and people, or sent the user to search the web.
- What we lose: the team is more reliable where a narrow role forces a tool call. On the long conversation, the budget expert has only `estimate_budget`, so it always calls it (3/3); the single agent multiplied 4 x 120€ itself in 2 of 3 runs. That case stays open for the single agent.
- Every hand-off is a place where data can get lost. Measured on "me, my parents and my two sisters" (5 people), 10 runs each: the team got 7/10 while the coordinator was asked to state the number of people (all 3 failures: it wrote "3 people" and the expert copied it); 10/10 once the coordinator passes who is traveling in the user's own words; the single agent 10/10.

## Alternatives

- **Team as the default:** narrow roles help the long conversation, but the team loses on pass rate, speed, tokens and anything outside its experts.
- **Team with a coordinator that answers general questions itself:** one prompt line would likely fix "local food", but it is still 1.7x slower and 2.4x more tokens for no gain elsewhere. Not tried.
- **A third, general expert:** more code, more tokens and one more hand-off. Not tried.
- **Route by question type in code** (a workflow instead of an agent): worth trying for narrow flows like "weather in X now" (M4 task 4), not for the whole app.
