# ADR-0001: Own agent loop instead of a framework

- **Status:** Accepted
- **Date:** 2026-12-09 (decided), 2026-12-16 (written down)

## Context

The assistant needs an agent loop: call the model, run the tools it asks for, send the results back, and repeat until it answers. Frameworks such as LangChain, the Vercel AI SDK or the Claude Agent SDK provide this.

Constraints:
- The project is a way to learn agent engineering, so the moving parts should be visible, not hidden behind abstractions.
- The default model is a small local one through Ollama, which speaks the same message format as the Claude API. The Anthropic SDK can talk to both.
- The UI shows each tool call as it starts and ends, so the loop has to emit those events.
- Evals and quick checks need to run without any LLM.

## Decision

Write the loop ourselves ([server/agent/agent.ts](../../server/agent/agent.ts), about 80 lines) on top of the Anthropic SDK, with tools served over MCP. Use no agent framework.

## Consequences

Good:
- Every step is visible and easy to change. The `team` and `handoff` modes needed only a `stopAfterTools` flag, and the evals wrap `runTool` to record each call and its result.
- One code path for Ollama and Claude, plus a scripted fake model for tests without an LLM.
- The loop emits exactly the events the UI needs (`text`, `tool_start`, `tool_end`).
- Few dependencies to learn, update or debug.

Bad:
- What a framework gives for free we have to build ourselves: retries, tracing, token and cost logging, and switching between model providers. Each of these is upcoming work in the plan.
- Less familiarity with the frameworks that client codebases often already use.
- Our own bugs: the loop is capped at 5 steps and stops on a too-long answer, but edge cases a framework has already met may still surprise us.

## Alternatives considered

- **LangChain / LangGraph:** widely used and has many integrations, but adds a large abstraction layer for a loop this small. Worth knowing well enough to read and debug in a client's codebase.
- **Vercel AI SDK:** good fit for streaming to a React UI, but another layer between us and the model API.
- **Claude Agent SDK:** a full agent runtime with built-in tools; more than this app needs, and tied to Claude, while the default model is local.

Revisit if the loop grows past what is comfortable to maintain, for example with long-running workflows, persistence of agent state, or many providers.
