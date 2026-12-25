import type Anthropic from "@anthropic-ai/sdk";
import { desc, eq, exists, sql } from "drizzle-orm";
import type { StoredSummary } from "../agent/history.ts";
import type { ModelUsage } from "../agent/provider.ts";
import { db } from "./database.ts";
import { chats, messages, modelCalls } from "./schema.ts";

export type ChatSummary = typeof chats.$inferSelect;

export function saveChat(id: string, title: string): void {
  db.insert(chats)
    .values({ id, title })
    .onConflictDoUpdate({ target: chats.id, set: { title } })
    .run();
}

/**
 * Chats with at least one saved message. A chat whose first request failed
 * keeps its model calls for the totals but is not shown.
 */
export function listChats(): ChatSummary[] {
  return db
    .select()
    .from(chats)
    .where(
      exists(db.select().from(messages).where(eq(messages.chatId, chats.id))),
    )
    .orderBy(desc(chats.createdAt))
    .all();
}

export function deleteChat(id: string): void {
  db.delete(chats).where(eq(chats.id, id)).run();
}

export function loadMessages(chatId: string): Anthropic.MessageParam[] {
  const rows = db
    .select({ message: messages.message })
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(messages.id)
    .all();
  return rows.map((row) => row.message);
}

export function appendMessages(
  chatId: string,
  newMessages: Anthropic.MessageParam[],
): void {
  if (newMessages.length === 0) return;
  db.insert(messages)
    .values(
      newMessages.map((message) => ({ chatId, role: message.role, message })),
    )
    .run();
}

export function loadSummary(chatId: string): StoredSummary {
  const row = db
    .select({ summary: chats.summary, summarizedCount: chats.summarizedCount })
    .from(chats)
    .where(eq(chats.id, chatId))
    .get();
  return row ?? { summary: null, summarizedCount: 0 };
}

export function saveSummary(chatId: string, { summary, summarizedCount }: StoredSummary): void {
  db.update(chats).set({ summary, summarizedCount }).where(eq(chats.id, chatId)).run();
}

export function appendModelCall(chatId: string, call: ModelUsage): void {
  db.insert(modelCalls).values({ chatId, ...call }).run();
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** Total tokens and cost of every model call in a chat. */
export function chatUsage(chatId: string): ChatUsage {
  const [row] = db
    .select({
      inputTokens: sql<number>`coalesce(sum(${modelCalls.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${modelCalls.outputTokens}), 0)`,
      costUsd: sql<number>`coalesce(sum(${modelCalls.costUsd}), 0)`,
    })
    .from(modelCalls)
    .where(eq(modelCalls.chatId, chatId))
    .all();
  return row;
}
