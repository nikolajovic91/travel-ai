# ADR-0004: "The weather in X now" is a workflow, not an agent turn

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Every question went to the agent. For "What's the weather in Rome right now?" the agent always does the same thing: the model reads the whole system prompt and all six tools, asks for `get_weather`, then a second model call rewrites the tool's text as an answer. The steps are fixed, so a model does not need to choose them.

We built the same question as a workflow (routing → one tool → template):

1. A router: one short model call with its own small prompt and one tool, `route_question`, that returns `{ intent: "weather_now" | "other", city }`, checked with Zod. It never answers.
2. Code calls `get_weather` for that city.
3. Code puts the tool's text into a template: "Right now in Rome, Italy: 5°C, wind 3.3 km/h."

`npm run compare:weather-now` ran both paths on the same four questions (one in Serbian), 5 runs each, twice, on gemma4 through Ollama. The router also got four questions it must leave to the agent: a weekday, two cities, a budget, and "And in Madrid?", which depends on the history.

## Decision

The workflow answers "the weather in X now" in the app and in the evals. Everything else goes to the agent.

| | Agent | Workflow |
|---|---|---|
| Right city and the tool's number | 36/40 | **40/40** |
| Median time | ~5 s | **~2 s** |
| Model calls | 2.1 | **1** |
| Input tokens reported by Ollama | 224 | **61** |
| Questions wrongly sent to the workflow | | **0/40** |

The agent's four failures: twice an answer without the tool's temperature, once two empty answers in a row (an error for the user), and once a correct answer only after a retry for an empty answer. The workflow cannot make these mistakes: there is no second model call, and the number goes straight from the tool to the template.

Ollama counts only the prompt tokens that are not in its cache, so the real input difference is larger: the agent sends about 2,000 tokens per call.

Two rules keep the cost and the risk low:

- **A free check in code first.** Only a message with a weather word (weather, cold, degrees, rain, "vreme"…) pays for the router. It may let through too much, never too little, because the router decides after it.
- **Any doubt goes to the agent:** a router answer that is not a valid `route_question` call, `weather_now` without a city, or a tool error (unknown city, Open-Meteo down). The worst case is today's behavior plus one short router call.

`WEATHER_WORKFLOW=off` turns it off, to measure the agent alone. The team modes do not use it.

## Consequences

- One question type is faster, cheaper and cannot invent a number.
- **What we lose:**
  - The template is plainer than the model's text, and it answers in English even to a question in Serbian.
  - A weather question the router sends on to the agent costs one more model call (~60 input tokens, ~2 s locally) for nothing.
  - Two paths to keep: a change to `get_weather`'s output text changes the answer the user sees.
  - The router reads only the last message, so it must recognize questions that depend on the history and leave them to the agent.
- **What we don't know:** how often users ask this. The comparison measures one question, not the traffic. If "weather now" is 2% of questions, the saving is small; at a client I'd check the logs before building this.

## Alternatives

- **Keep only the agent.** Simpler, one path. Rejected: the agent was slower and less reliable on a question whose steps never change.
- **Router in code only (a regex for "weather" + "now").** Free and instant, but it cannot reliably find the city ("u Beogradu") or tell "now" from "on Saturday". Kept as the first, free filter in front of the model router.
- **A cheaper model for the agent's second call.** Still two calls and still a model rewriting the number.
