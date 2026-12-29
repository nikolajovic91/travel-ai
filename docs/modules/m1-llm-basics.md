# M1: LLM basics

**Goal:** be able to explain to a client and in an interview how the agent works, what one question costs, and why.

## What was done

- **Usage per conversation.** Every model call stores input and output tokens and cost; totals are summed per conversation (`1f2977a`).
- **Cost and speed per question type.** `npm run measure` runs two weather, two budget and two combined questions, five times each after one warm-up run, and saves a report to `docs/measurements/`. Run on gemma4 (Ollama) and Claude Haiku 5.5.
- **Explanation for a client.** `docs/how-our-agent-works.md`: half a page for a travel agency owner, without jargon.
- **Theory with project examples** in [`docs/interview/llm-basics.md`](../interview/llm-basics.md): tokens and cost, context window, sampling, stop reasons, streaming, extended thinking, model choice (small or large, local or API or Bedrock).

## Why it matters

- Cost is measured, not guessed. About 83% of a question's cost on Haiku is input, mostly the fixed system prompt and tool definitions sent on every model call, so prompt caching is the first lever (up to about 75% cheaper, since output isn't cached).
- Every model call resends the whole conversation, so cost grows roughly with the square of the number of steps.
- Measuring cost surfaced a quality problem: gemma4 sometimes asked for details it had already been given. Read the answers before trusting the numbers.
- A model can ask for several tools in one response: a combined question used 4 tools in 2 model calls.
- For a client: one claim, one number, the most recent one, in their units ("about $1 per 1,000 questions").

## Numbers (22 December 2026, 5 runs per question)

| Model | Weather | Budget | Combined | Cost per question | Asked for details it had |
|---|---|---|---|---|---|
| gemma4 (Ollama) | 9.0 s | 9.3 s | 25.6 s | $0 per token | 5 of 30 |
| Claude Haiku 5.5 | 2.3 s | 2.4 s | 4.4 s | about $0.001 | 0 of 30 |

The whole Haiku measurement cost about $0.03.

## Left for later

- gemma4 over-asking: eval cases first, then a prompt change (M2).
- Prompt caching, measured before and after (M7). The date in the system prompt must move after the stable part first.
- Raise the Ollama `max_tokens` from 1024 if M2 answers get cut off.
