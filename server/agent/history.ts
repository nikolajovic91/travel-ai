import type Anthropic from "@anthropic-ai/sdk";
import { loadPrompt } from "../prompts/load-prompt.ts";
import { callModel, type ModelUsage } from "./provider.ts";

// Ollama runs with a 4,096-token context: about 1,000 go to the system prompt
// and tool definitions and up to 1,024 to the answer. The estimate below is
// rough, so the threshold leaves a margin. On Claude the reason is cost and
// "lost in the middle", not the limit.
// SUMMARY_THRESHOLD_TOKENS=100000 turns summarizing off, e.g. for a comparison eval.
export const SUMMARY_THRESHOLD_TOKENS = Number(process.env.SUMMARY_THRESHOLD_TOKENS ?? 1500);
export const KEEP_LAST_MESSAGES = 6;

/** What is stored per chat: the summary and how many first messages it covers. */
export interface StoredSummary {
  summary: string | null;
  summarizedCount: number;
}

export const NO_SUMMARY: StoredSummary = { summary: null, summarizedCount: 0 };

export interface CompactedHistory extends StoredSummary {
  /** The messages to send: everything after the summarized part. */
  messages: Anthropic.MessageParam[];
  /** True when a new summary was made in this call, so it should be saved. */
  summarized: boolean;
}

export type Summarize = (
  previous: string | null,
  messages: Anthropic.MessageParam[],
) => Promise<string>;

/** About 4 characters per token in English. Rough, but needs no model call. */
export function estimateTokens(messages: Anthropic.MessageParam[]): number {
  return Math.ceil(JSON.stringify(messages).length / 4);
}

/** A message the user typed, not tool results sent back on the user's turn. */
function isUserQuestion(message: Anthropic.MessageParam): boolean {
  if (message.role !== "user") return false;
  if (typeof message.content === "string") return true;
  return !message.content.some((block) => block.type === "tool_result");
}

/**
 * Where to cut: the latest user question that still leaves `keepLast` messages
 * after it. Cutting there never separates a tool call from its result, and the
 * kept part starts with a user turn, as the API requires. 0 means no cut.
 */
export function findCut(messages: Anthropic.MessageParam[], keepLast: number): number {
  for (let i = messages.length - keepLast; i > 0; i--) {
    if (isUserQuestion(messages[i])) return i;
  }
  return 0;
}

/**
 * Drops the part the stored summary already covers and, if the rest is still
 * too long, summarizes its older part too.
 */
export async function compactHistory(
  all: Anthropic.MessageParam[],
  stored: StoredSummary,
  summarize: Summarize,
  { threshold = SUMMARY_THRESHOLD_TOKENS, keepLast = KEEP_LAST_MESSAGES } = {},
): Promise<CompactedHistory> {
  // A summary that covers more than the history has is stale: ignore it.
  const { summary, summarizedCount } =
    stored.summarizedCount <= all.length ? stored : NO_SUMMARY;
  const recent = all.slice(summarizedCount);
  const unchanged = { messages: recent, summary, summarizedCount, summarized: false };

  if (estimateTokens(recent) <= threshold) return unchanged;
  const cut = findCut(recent, keepLast);
  if (cut === 0) return unchanged;

  return {
    messages: recent.slice(cut),
    summary: await summarize(summary, recent.slice(0, cut)),
    summarizedCount: summarizedCount + cut,
    summarized: true,
  };
}

/** Adds the summary to the system prompt, so the message order stays as it was. */
export function withSummary(system: string, summary: string | null): string {
  if (!summary) return system;
  return `${system}\n${loadPrompt("summary-section", { summary })}`;
}

/** The conversation as plain text, so the summarizer needs no tool definitions. */
export function transcript(messages: Anthropic.MessageParam[]): string {
  const lines: string[] = [];
  for (const message of messages) {
    const speaker = message.role === "user" ? "User" : "Assistant";
    if (typeof message.content === "string") {
      lines.push(`${speaker}: ${message.content}`);
      continue;
    }
    for (const block of message.content) {
      if (block.type === "text") lines.push(`${speaker}: ${block.text}`);
      if (block.type === "tool_use") {
        lines.push(`Assistant called ${block.name} with ${JSON.stringify(block.input)}`);
      }
      if (block.type === "tool_result") {
        const text = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
        lines.push(`Tool result: ${text.slice(0, 300)}`);
      }
    }
  }
  return lines.join("\n");
}

/** Summarizes with the same model as the agent; its cost goes to `onUsage`. */
export async function summarizeWithModel(
  previous: string | null,
  messages: Anthropic.MessageParam[],
  onUsage: (usage: ModelUsage) => void,
): Promise<string> {
  const content =
    (previous ? `<previous_summary>\n${previous}\n</previous_summary>\n` : "") +
    `<conversation>\n${transcript(messages)}\n</conversation>`;
  const { response, usage } = await callModel(
    loadPrompt("summarize"),
    [{ role: "user", content }],
    [],
    () => {},
  );
  onUsage(usage);
  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  if (!text) throw new Error("The model returned an empty summary.");
  return text;
}
