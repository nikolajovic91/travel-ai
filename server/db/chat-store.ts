import type Anthropic from "@anthropic-ai/sdk";
import { desc, eq } from "drizzle-orm";
import { db } from "./database.ts";
import { chats, messages } from "./schema.ts";

export type ChatSummary = typeof chats.$inferSelect;

export function saveChat(id: string, title: string): void {
  db.insert(chats)
    .values({ id, title })
    .onConflictDoUpdate({ target: chats.id, set: { title } })
    .run();
}

export function listChats(): ChatSummary[] {
  return db.select().from(chats).orderBy(desc(chats.createdAt)).all();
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
