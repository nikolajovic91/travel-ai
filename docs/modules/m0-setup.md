# M0: Project setup

**Goal:** a clean start, so everything after this is visible and measurable.

## What was done

- **Baseline.** The whole app moved to English (prompts, tools, evals, UI). Full eval on the local model: 35/36.
- **Dates in code.** The local model guessed dates for "from Saturday to Tuesday" (0/3) and "for 5 days". The weather tool now takes weekday names and trip length, and code works out the dates, with unit tests. Both cases pass.
- **Model provider.** `AGENT_PROVIDER` picks Ollama (default), Claude or a fake model. Claude is opt-in per command. Every model call logs tokens and cost.
- **First Claude run.** Claude Haiku 5.5: 33/36 in 112 s for $0.028. It failed the off-topic case (it gave a sarma recipe) because the prompt never said what is out of scope. A scope rule fixed it.
- **Docs.** A real README with an architecture diagram, `CLAUDE.md` with project rules, ADR-0001 (own agent loop), and interview notes.

## Why it matters

- Measure, change one thing, measure again. Several "fixes" were not needed (the language switch fixed sarma on the local model) and one "pass" was luck (the local model covered a missing prompt rule).
- An eval result belongs to the model it was measured on. Switching models means re-running everything.
- Deterministic work belongs in code. The model copies words from the user; the tool computes.

## Numbers

| Model | Pass rate | Time | Cost |
|---|---|---|---|
| gemma4 (Ollama) | 35/36 | ~5–6 min (about 9 s per run) | $0 |
| qwen3:8b (Ollama) | 31/36 | ~20 min (32.5 s per run) | $0 |
| Claude Haiku 5.5 | 33/36, then sarma 5/5 with the scope rule | 112 s | $0.028 |

## Left for later

- Sonnet 5.5 and Opus 5.5 comparison: after RAG (M5), when differences will show.
- Retry and backoff for the weather API: M3.
