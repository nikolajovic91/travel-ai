import type Anthropic from "@anthropic-ai/sdk";
import type { BookingPreview } from "../../shared/api.ts";
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const chats = sqliteTable("chats", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  /** Summary of the oldest messages, made when the history grew too long. */
  summary: text("summary"),
  /** How many first messages the summary covers; they are not sent to the model. */
  summarizedCount: integer("summarized_count").notNull().default(0),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: text("chat_id")
    .notNull()
    .references(() => chats.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  message: text("message", { mode: "json" })
    .$type<Anthropic.MessageParam>()
    .notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

/** One row per model call: tokens and cost. A chat's total is their sum. */
export const modelCalls = sqliteTable("model_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: text("chat_id")
    .notNull()
    .references(() => chats.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  costUsd: real("cost_usd").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

/**
 * A tool call the model made that waits for the user to confirm it. The data
 * to save is read from here, never from the browser, and the status changes
 * from "pending" only once, so a double click cannot run it twice.
 */
export const pendingActions = sqliteTable("pending_actions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: text("chat_id")
    .notNull()
    .references(() => chats.id, { onDelete: "cascade" }),
  toolUseId: text("tool_use_id").notNull().unique(),
  toolName: text("tool_name").notNull(),
  /** What the user was shown: the model's input checked and completed in code. */
  preview: text("preview", { mode: "json" }).$type<BookingPreview>().notNull(),
  /** Results of the other tools from the same model response. */
  otherResults: text("other_results", { mode: "json" })
    .$type<Anthropic.ToolResultBlockParam[]>()
    .notNull(),
  /** pending, confirmed, declined, or not_confirmed (the user wrote a new message). */
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  resolvedAt: text("resolved_at"),
});

/** Hotel booking requests the user confirmed. */
export const bookingRequests = sqliteTable("booking_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chatId: text("chat_id")
    .notNull()
    .references(() => chats.id, { onDelete: "cascade" }),
  city: text("city").notNull(),
  checkIn: text("check_in").notNull(),
  checkOut: text("check_out").notNull(),
  nights: integer("nights").notNull(),
  guests: integer("guests").notNull(),
  roomType: text("room_type").notNull(),
  maxPricePerNight: real("max_price_per_night"),
  notes: text("notes"),
  status: text("status").notNull().default("requested"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
