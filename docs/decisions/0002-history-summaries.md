# ADR-0002: Summarize long chat histories and store the summary

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Every request sends the whole saved history to the model, tool calls and results included. Ollama runs gemma4 with a 4,096-token context and silently cuts the start of a prompt that does not fit, which can drop the system prompt with its rules. On Claude the limit is far away, but every step of the agent loop pays for the whole history again, and models follow the middle of a long context less well.

## Decision

- When the history goes over a threshold (1,500 estimated tokens, `SUMMARY_THRESHOLD_TOKENS`), the older part is summarized by the same model and only the last 6 messages are sent as they are ([server/agent/history.ts](../../server/agent/history.ts)).
- Size is estimated from length (about 4 characters per token), not counted exactly.
- The cut is always before a user question, so a tool call and its result stay together.
- The summary is stored in the `chats` table with the number of messages it covers, and made again only when the messages after it pass the threshold. All messages stay in the database.
- The summary goes into the system prompt as facts the user already gave ([server/prompts/summary-section.md](../../server/prompts/summary-section.md)).

## Consequences

- Long chats fit the local model's context and cost less per step.
- What we lose: details that are not in the summary are gone for the model. A bad summary stays until the next one is made.
- The first request over the threshold waits for an extra model call (seconds on gemma4).
- The estimate can be off by 20–30%, so the threshold keeps a margin.
- How the summary is worded matters a lot on a small model: "summarized" gave 1/10 on the long-conversation eval, "facts the user already gave... pass them to tools" 7/10, against 9/10 without any summary.

## Alternatives

- **Make the summary again on every request:** less code and no new columns, but one more model call on every request of a long chat.
- **Exact token count** (`count_tokens` or the model's tokenizer): exact, but an extra call, only on Claude, and one implementation per model. Not needed for a trigger with a margin.
- **Drop old messages without a summary** (sliding window): simplest, but the facts from the start of the chat (city, dates, people) are lost.
- **Summary as a message at the start of the conversation** instead of in the system prompt: not tried yet; open item.
