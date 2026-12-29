# M2: Prompt and context engineering, structured outputs

**Goal:** prompts treated as code (versioned, tested, structured), answers that code can read reliably, and long conversations that don't break the context.

## What was done

- **Prompts in files.** `server/prompts/*.md` with a version and a content hash; evals print which versions they tested (`20c42c6`). The refactor was proven by comparing the built prompts byte for byte.
- **XML sections** in the agent prompt (v2: `<role>`, `<scope>`, `<calendar>`, `<rules>`, `13718d5`). A further weather rule (v3) did not help and was reverted (`aa0c9bb`).
- **Fixes found in M1, in code where possible** (`7128fe1`, `4e17ec7`, `ee822e9`): `startDay: "weekend"`, a start day without an end means one day, and the prompt example "on Friday" instead of "weekdays".
- **Structured output:** `POST /api/itinerary` returns a day-by-day plan as JSON. The model fills in a tool whose input schema comes from the same Zod schema that validates the answer; one retry with the error message; totals are computed in code (`42372ad`).
- **Itinerary in the UI:** day cards on `/itinerary`; the type is imported from the server schema; leaving the page cancels the request with an AbortController (`1441255`).
- **History summaries:** above an estimated 1,500 tokens, older messages are summarized and stored with the chat; the last messages stay word for word, and the cut is always before a user question ([ADR-0002](../decisions/0002-history-summaries.md), `2ccf967`).
- **Theory with project examples** in [`docs/interview/prompts.md`](../interview/prompts.md): system prompt, XML tags, few-shot, prompt versions and hashes, overfitting the eval set, structured output, context engineering, summaries.

## Why it matters

- Where code decides, results are stable; where the model must obey an error message, they jump (Paris 9/10, then 0/10 on the same code). Moving a rule into code gave 10/10.
- A prompt example must not be an eval question, or the eval measures memory, not behaviour.
- XML sections did not change the small model's score (44/45 both ways). Kept for readability, not for a measured gain.
- Structured output is validated, not trusted: Haiku needed the retry in 2 of 24 requests, gemma4 in none.
- Summaries trade accuracy for staying within limits and cost, and the price depends on the model: 7/10 on gemma4 (control without summary 9/10), 10/10 on Haiku. The facts were in the summary every time; the small model trusted them less than the user's own words.
- Run one eval at a time on the local GPU: two at once made runs 2.3 times slower and changed the results.

## Numbers (25 December 2026)

| Eval | gemma4 (Ollama) | Claude Haiku 5.5 |
|---|---|---|
| Full agent eval | 44/45 (98%), 15 cases, ~9 s per run | **48/48 (100%)**, 16 cases, 4.2 s per run, $0.041 |
| Long conversation, Lisbon x 10 | 7/10 (9/10 without summary) | 10/10 |
| Itinerary, 8 x 3 | 24/24 on the first try, 45 s per request | 24/24 (2 after the retry), 3.0 s per request |

The Haiku runs cost about $0.06 in total.

## Left for later

- Summary as a message at the start of the history instead of in the system prompt, and a second long-conversation case, before tuning the wording further.
- Few-shot examples in `budget-expert.md`: two of three answer "3 people"; add varied examples and eval cases with 1 and 5 travellers (M3).
- The itinerary eval does not print cost (M7).
- 45 s per itinerary on gemma4, and the server keeps generating after the browser cancels (M7).
