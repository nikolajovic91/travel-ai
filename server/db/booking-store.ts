import type Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, sql } from "drizzle-orm";
import type { PendingAction } from "../agent/agent.ts";
import {
  bookingCreatedText,
  DECLINED_TEXT,
  NOT_CONFIRMED_TEXT,
  type BookingPreview,
} from "../booking/booking.ts";
import { db } from "./database.ts";
import { bookingRequests, messages, pendingActions } from "./schema.ts";

export interface StoredPendingAction {
  toolUseId: string;
  toolName: string;
  preview: BookingPreview;
}

export function savePendingAction(chatId: string, pending: PendingAction): void {
  db.insert(pendingActions)
    .values({
      chatId,
      toolUseId: pending.toolUseId,
      toolName: pending.name,
      preview: pending.preview,
      otherResults: pending.otherResults,
    })
    .run();
}

export function loadPendingAction(chatId: string): StoredPendingAction | undefined {
  const row = db
    .select({
      toolUseId: pendingActions.toolUseId,
      toolName: pendingActions.toolName,
      preview: pendingActions.preview,
    })
    .from(pendingActions)
    .where(and(eq(pendingActions.chatId, chatId), eq(pendingActions.status, "pending")))
    .orderBy(desc(pendingActions.id))
    .get();
  return row;
}

export type Decision = "confirmed" | "declined" | "not_confirmed";

const NOT_CONFIRMED_REPLY = "The booking request was not confirmed, so nothing was booked.";

/**
 * Applies the user's decision in one transaction: marks the action resolved,
 * saves the booking if confirmed, and appends the tool results to the history.
 * Either all of it is saved or none of it.
 *
 * Returns null if the action is not pending anymore (a second click, or another
 * tab): the status changes only from "pending", so the booking is saved once.
 */
export function resolvePendingAction(
  chatId: string,
  toolUseId: string,
  decision: Decision,
): { bookingId?: number } | null {
  return db.transaction((tx) => {
    const [action] = tx
      .update(pendingActions)
      .set({ status: decision, resolvedAt: sql`(datetime('now'))` })
      .where(
        and(
          eq(pendingActions.chatId, chatId),
          eq(pendingActions.toolUseId, toolUseId),
          eq(pendingActions.status, "pending"),
        ),
      )
      .returning()
      .all();
    if (!action) return null;

    // The booking is saved from what the user was shown, never from the request body.
    const preview = action.preview;
    let bookingId: number | undefined;
    let text = decision === "declined" ? DECLINED_TEXT : NOT_CONFIRMED_TEXT;
    if (decision === "confirmed") {
      const [booking] = tx
        .insert(bookingRequests)
        .values({
          chatId,
          city: preview.city,
          checkIn: preview.checkIn,
          checkOut: preview.checkOut,
          nights: preview.nights,
          guests: preview.guests,
          roomType: preview.roomType,
          maxPricePerNight: preview.maxPricePerNight ?? null,
          notes: preview.notes ?? null,
        })
        .returning({ id: bookingRequests.id })
        .all();
      bookingId = booking.id;
      text = bookingCreatedText(booking.id, preview);
    }

    const result: Anthropic.ToolResultBlockParam = {
      type: "tool_result",
      tool_use_id: toolUseId,
      content: text,
      is_error: decision !== "confirmed",
    };
    const added: Anthropic.MessageParam[] = [
      { role: "user", content: [...action.otherResults, result] },
    ];
    // A new message instead of a click: close the turn here, so the new
    // question starts a turn of its own, as the history expects.
    if (decision === "not_confirmed") added.push({ role: "assistant", content: NOT_CONFIRMED_REPLY });
    tx.insert(messages)
      .values(added.map((message) => ({ chatId, role: message.role, message })))
      .run();

    return { bookingId };
  });
}
