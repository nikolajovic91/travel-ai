# travel-ai

Trip-planning chat agent: React UI, Express API, own agent loop, MCP tools, SQLite. Runs on a small local model through Ollama by default. See [README.md](README.md) for the architecture and settings.

## Commands

- `npm test`: unit tests (fast, no LLM). Run before every commit.
- `npx tsc -b` and `npm run lint`: type check and lint. Run before every commit.
- `npm run eval`: agent evals on local Ollama, about 9 s per run, so 5–6 min for the full suite. Use `EVAL_FILTER=<part of case name>` to run only what changed. Run one eval at a time: two evals share the local GPU and the numbers stop being comparable. The user runs evals in their own terminal: give them the exact command and wait for the pasted output.
- `AGENT_PROVIDER=fake npx tsx server/agent/run-agent.ts`: quick end-to-end check without an LLM.
- The agent runs on Ollama by default. Use Claude only when asked, per command: `AGENT_PROVIDER=claude npm run eval` (costs money). Never set `AGENT_PROVIDER=claude` in `.env`.

## Rules

- Everything in the app is in English: code, comments, prompts, tool descriptions, UI text, eval cases.
- Deterministic work (math, dates, counting) belongs in code, not in the model. The model passes words it can copy from the user's message; the tool computes. Example: `startDay` in `get_trip_weather`.
- Code that does such work gets unit tests next to it (`*.test.ts`, `node:test`). Pass "today" in as a parameter so tests do not depend on the current date.
- Tool descriptions and error messages are written for the model: say when to use the tool, what it cannot do, and what to send instead.
- Evals check outcomes, not implementation details, so a different valid tool call still passes.
- Fix an agent problem in this order: add or find an eval case that fails, change one thing, re-run the eval, record the result.
- Update README.md in the same commit as every significant change: new tool or feature, architecture change, new script, or eval results (add a row to the Results table).
- Record each significant architecture decision as a short ADR in `docs/decisions/` (Context, Decision, Consequences incl. what we lose, Alternatives). Never edit an accepted ADR; write a new one that supersedes it.
