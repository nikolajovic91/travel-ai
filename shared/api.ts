/**
 * The contract between the server and the browser: every shape that goes over
 * the wire. Both sides import it, so a change here breaks the build on the side
 * that was not updated, instead of failing at runtime.
 *
 * Types only, plus small constant lists: the browser must not pull in server code.
 * Data coming in is still checked at runtime (Zod), because types are gone then.
 */

// --- Usage ---

/** Tokens and cost of one model call. */
export interface ModelUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** Tokens and cost of every model call in a chat, summed. */
export type ChatUsage = Omit<ModelUsage, "model">;

// --- Booking ---

export const ROOM_TYPES = ["single", "double", "family"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

/** A booking request as the user sees and confirms it. Dates and totals come from code. */
export interface BookingPreview {
  city: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  roomType: RoomType;
  maxPricePerNight?: number;
  /** maxPricePerNight × nights, if the user gave a price. */
  maxTotal?: number;
  notes?: string;
}

/**
 * pending and handled come from the server too; sending, confirmed and declined
 * are set by the browser while the user decides.
 * handled: the server already had a decision, e.g. from another tab.
 */
export type ConfirmationStatus = "pending" | "sending" | "confirmed" | "declined" | "handled";

export interface Confirmation {
  toolUseId: string;
  preview: BookingPreview;
  status: ConfirmationStatus;
  error?: string;
}

// --- Chats (GET /api/chats) ---

export type ToolStatus = "running" | "done" | "error";

export interface ToolView {
  name: string;
  /** City from the tool input, shown next to the tool name. */
  detail?: string;
  status: ToolStatus;
}

export interface MessageView {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools?: ToolView[];
  confirmation?: Confirmation;
}

export interface ChatView {
  id: string;
  title: string;
  messages: MessageView[];
  usage: ChatUsage;
}

// --- Stream events (POST /api/chat and /api/chats/:id/confirm) ---

/** What the agent reports while it works. */
export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; name: string; input: unknown }
  | { type: "tool_end"; name: string; isError: boolean }
  /** Tokens and cost of one model call; a turn can have several. */
  | { type: "usage"; usage: ModelUsage }
  /** A tool waits for the user to confirm; the turn ends here. */
  | { type: "confirm"; toolUseId: string; name: string; preview: BookingPreview };

/** One line of the NDJSON stream: the agent's events plus how the turn ended. */
export type StreamEvent =
  | AgentEvent
  | { type: "error"; message: string }
  | { type: "done" };
